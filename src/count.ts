// Your count. The server decides it; this page only reports taps, keeps them on the device until the server has dealt
// with them, and shows the last answer plus what is still on its way.
//
// No two taps of one page load share a time, and the server remembers how far it has counted each page load. So taps
// may be reported late, twice, or by another tab that found them on the device, and each still counts once.
//
// The tabs of a browser are one person, whoever the device says that is. Each tab sees what the others write a moment
// late, so what is written carries the server's time, and the latest news wins.

/** ms since the page opened, x and y from the middle of the window, ms held (-1 unknown), and by what: see BY. */
export type Tap = [t: number, x: number, y: number, hold: number, by: number];
export const BY = { touch: 0, mouse: 1, pen: 2, keyboard: 3, assistive: 4 } as const;

/** What the server says of somebody, and when it said so, on its own clock. */
type News = { at: number; count: number; rank: number | null; name: string | null; ahead: { name: string; count: number } | null };
export interface Me extends News {
  /** Who this is, for the tabs of this browser. The key is made from it, unless the cookie had one. Empty: not known yet. */
  id: string;
  key: string | null;
  /** The site's cookie has a copy of the key (api/me.js). */
  copied?: boolean;
}
/** What is on the device of one page load: when it began and when this was saved, on the device's clock, whether the
 *  page was going away, and the taps the server has not dealt with. */
type Visit = { began: number; saved: number; left: boolean; taps: Tap[] };
export type Say = 'follow' | 'rest' | 'full';
/** `upto`: the time of the last tap dealt with. Later ones are to be sent again. */
type Reply = News & { key?: string; every: number; upto: number; say?: Say };
export type NameError = 'taken' | 'length' | 'letters' | 'word' | 'later' | 'offline';

const ME = 'trout';
const UNSENT = 'trout-unsent-';
const COPY = '/api/me';
/** Taps in one report. */
const MOST = 600;
/** Taps kept: as many as can count in a day. */
const FULL = 20_000;
const DAY = 86_400_000;
const FIRST = 2500;

const random = (length: number) => Array.from(crypto.getRandomValues(new Uint8Array(length)), (n) => 'abcdefghijklmnopqrstuvwxyz234567'[n & 31]).join('');
const nobody = (): Me => ({ id: '', key: null, at: 0, count: 0, rank: null, name: null, ahead: null });
const somebody = (at: number): Me => ({ ...nobody(), id: random(26), at });

export class Count {
  me = nobody();
  /** False while the server cannot be reached. */
  online = true;
  onChange: () => void = () => {};
  onSay: (say: Say | null) => void = () => {};
  /** This page load and its taps that are not dealt with yet; the time of the last one, and when by it the page opened. */
  private run = random(16);
  private taps: Tap[] = [];
  private last = 0;
  private began = 0;
  /** Taps of other page loads: left on the device, or being made in another tab right now. */
  private others = 0;
  private every = 6000;
  private timer: ReturnType<typeof setTimeout> | null = null;
  private due = 0;
  /** Nothing goes out before this: the server asked for a pause. */
  private shut = 0;
  /** What is being said to the server right now. */
  private talk: Promise<void> | null = null;
  private saving = false;
  /** The device does keep who we are. A private window may not. */
  private kept = false;
  /** How often the cookie did not work. */
  private failures = 0;
  /** What is shown never drops while the server is only making up its mind. */
  private held = 0;
  /** The trout has had enough for now: taps move it, not the number. */
  private asleep = false;

  constructor(
    private readonly server: string,
    private readonly store: Pick<Storage, 'getItem' | 'setItem' | 'removeItem' | 'key' | 'length'>,
    private readonly now: () => number = () => Date.now(),
    /** Since the page opened. The device's clock may be set while it is open; this one never jumps. */
    private readonly since: () => number = () => performance.now(),
  ) {
    this.me = this.known() ?? this.me;
    for (const name of this.unsent()) if (!this.visit(name)) this.store.removeItem(name);
    this.recount();
    void this.alone(() => this.report());
  }

  /** Taps not dealt with yet. */
  get waiting() {
    return this.taps.length + this.others;
  }

  get shown() {
    return Math.max(this.me.count + (this.asleep ? 0 : this.waiting), this.held);
  }

  tap(x: number, y: number, by: number): Tap {
    this.trim(this.taps, this.began);
    const since = this.since();
    this.began = this.now() - since;
    this.last = Math.max(Math.round(since), this.last + 1);
    const tap: Tap = [this.last, Math.round(x), Math.round(y), -1, by];
    this.taps.push(tap);
    if (this.held) this.held++;
    this.save();
    this.plan(this.me.key ? this.every : FIRST);
    return tap;
  }

  /** Before the page goes away. What gets no answer stays on the device, and the next page reports it. */
  leave() {
    this.look();
    this.keep(true);
    if (!this.talk) void this.alone(() => this.report(true));
  }

  /** Another tab has changed what is on the device, or this page was away and is back. */
  heard(wait = this.every) {
    this.look();
    this.recount();
    this.onChange();
    if (this.waiting || !this.me.id) this.plan(wait);
  }

  /** Puts a name on the board. What was tapped before is reported first. */
  name(name: string): Promise<NameError | null> {
    return this.alone(async () => {
      await this.report();
      try {
        const answer = this.me.key ? await this.ask<Reply & { error?: NameError }>('/name', { key: this.me.key, name }) : null;
        if (!answer?.ok) return answer?.body.error ?? 'offline';
        this.learn(answer.body);
        this.onChange();
        return null;
      } catch {
        return 'offline';
      }
    });
  }

  /** Deletes everything the server knows about this browser, then everything the browser knows. Whoever taps on is
   *  somebody new, in every tab. */
  forget(): Promise<boolean> {
    return this.alone(async () => {
      try {
        // The cookie may know somebody this page does not know of yet.
        await this.settle();
        const answer = await this.ask<{ at?: number }>('/forget', this.who);
        if (!answer?.ok && answer?.status !== 401) return false;
        for (const name of this.unsent()) this.store.removeItem(name);
        this.restart(somebody(Math.max(this.me.at, answer.body.at ?? 0)));
        this.write(ME, this.me);
        return await this.copy();
      } catch {
        return false;
      }
    });
  }

  async board(): Promise<{ top: [string, number][]; players: number; taps: number } | null> {
    const answer = await this.ask<{ top: [string, number][]; players: number; taps: number }>('/board').catch(() => null);
    return answer?.ok ? answer.body : null;
  }

  // ---- With the server -----------------------------------------------------------------------------------------------

  /** One thing at a time. */
  private alone<T>(work: () => Promise<T>): Promise<T> {
    const turn = this.talk ? this.talk.then(work) : work();
    const over = () => {
      if (this.talk === talk) this.talk = null;
    };
    const talk: Promise<void> = turn.then(over, over);
    this.talk = talk;
    return turn;
  }

  private plan(wait: number) {
    const at = Math.max(this.since() + wait, this.shut);
    if (this.timer !== null) {
      if (this.due <= at) return;
      clearTimeout(this.timer);
    }
    this.due = at;
    this.timer = setTimeout(() => {
      this.timer = null;
      void this.alone(() => this.report());
    }, at - this.since());
  }

  /** Reports the oldest taps that are not dealt with. */
  private async report(leaving = false): Promise<void> {
    if (this.since() < this.shut) return this.plan(0);
    let wait = this.every;
    try {
      await this.settle();
      this.look();
      const next = this.next();
      if (next && this.me.id) {
        const to = next.taps.at(-1)![0];
        const now = Math.max(Math.round(next.now), to);
        const answer = await this.ask<Reply>('/tap', { ...this.who, run: next.run, now, taps: next.taps }, leaving);
        if (answer) this.online = answer.ok || [400, 401, 429].includes(answer.status);
        if (answer?.ok) {
          this.take(answer.body, next.run);
          // It took everything, and there is more than what was tapped just now.
          const more = this.next();
          wait = answer.body.upto >= to && more && (more.run !== this.run || more.taps.length === MOST) ? 1500 : this.every;
        } else if (answer?.status === 401) {
          // The key means nothing to the server any more: start over with what is still unsent.
          this.become(somebody(this.me.at));
          wait = 500;
        } else if (answer?.status === 400) this.drop(next.run, to);
      }
      if (this.me.key && !this.me.copied && this.failures < 4) await this.copy();
    } catch {
      this.online = false;
      wait = Math.max(wait, 10_000);
    }
    this.onChange();
    if (this.waiting || !this.me.id) this.plan(wait);
  }

  /** What to report next: taps other page loads left behind, then our own. */
  private next(): { run: string; now: number; taps: Tap[] } | null {
    for (const name of this.unsent()) {
      const visit = this.visit(name);
      // Another tab may be adding to them right now, and then it reports them itself.
      if (visit && (visit.left || Math.abs(this.now() - visit.saved) > 10_000))
        return { run: name.slice(UNSENT.length), now: this.now() - visit.began, taps: visit.taps.slice(0, MOST) };
    }
    const taps = this.trim(this.taps, this.began).slice(0, MOST);
    return taps.length ? { run: this.run, now: this.since(), taps } : null;
  }

  private take(r: Reply, run: string) {
    const before = this.shown;
    this.drop(run, r.upto);
    this.learn(r);
    this.held = r.say === 'follow' ? before : 0;
    this.asleep = r.say === 'rest' || r.say === 'full';
    this.onSay(r.say ?? null);
  }

  /** An answer may have been overtaken by a later one, given to another tab. */
  private learn({ at, count, rank, name, ahead, every, key }: Reply) {
    this.every = Math.max(2000, every);
    if (at >= this.me.at) this.become({ ...this.me, key: this.me.key ?? key ?? null, at, count, rank, name, ahead });
  }

  private drop(run: string, upto: number) {
    const left = (taps: Tap[]) => taps.filter(([t]) => t > upto);
    if (run === this.run) {
      this.taps = left(this.taps);
      this.keep();
    } else {
      const visit = this.read<Visit>(UNSENT + run);
      if (visit) this.put(run, { ...visit, taps: left(visit.taps) });
      this.recount();
    }
  }

  /** Says something to the server. Throws where that does not work, or the server has asked for a pause. Null: by the time
   *  the answer is here we are somebody else, and it is not for us. */
  private async ask<T>(path: string, body?: object, keepalive = false): Promise<{ ok: boolean; status: number; body: T } | null> {
    if (this.since() < this.shut) throw new Error('not yet');
    const { run } = this;
    const post = body && { method: 'POST', body: JSON.stringify(body), headers: { 'content-type': 'text/plain' }, keepalive };
    const answer = await fetch(this.server + path, { ...post, signal: AbortSignal.timeout(15_000) });
    const { ok, status } = answer;
    const said = await answer.json().catch((e) => {
      if (ok) throw e; // cut short: as good as lost
      return {};
    });
    // Too much, or in trouble: left alone for as long as it asks. (And not everybody back at the same moment.)
    if ((status === 429 || status >= 500) && !said.error) {
      const seconds = Math.max(5, said.retry ?? 30);
      this.shut = this.since() + (seconds + Math.random() * Math.min(60, seconds * 0.3)) * 1000;
    }
    this.look();
    return run === this.run ? { ok, status, body: said } : null;
  }

  // ---- Who this is ---------------------------------------------------------------------------------------------------

  private get who() {
    const { id, key } = this.me;
    return key ? { key } : { key, seed: id };
  }

  /** Whom the device says we are. */
  private known(): Me | null {
    const me = this.read<Me>(ME);
    this.kept = !!me?.id;
    return this.kept ? me : null;
  }

  /** Goes by what is on the device: another tab may have later news, or have had us forgotten. */
  private look() {
    if (!this.me.id) return; // see `settle`
    const { kept } = this;
    const me = this.known();
    if (!me) return void (kept && this.restart(nobody())); // thrown away, or this device never keeps anything
    if (me.at < this.me.at) this.write(ME, this.me);
    else if (me.id === this.me.id || (me.key && me.key === this.me.key)) this.me = me;
    else this.restart(me);
  }

  private become(me: Me) {
    this.me = me;
    this.write(ME, me);
  }

  /** From here on somebody else, or nobody for now. What was tapped before goes with whom it was tapped by. */
  private restart(me: Me) {
    this.store.removeItem(UNSENT + this.run);
    this.run = random(16);
    this.taps = [];
    this.me = me;
    this.held = 0;
    this.asleep = false;
    this.recount();
    this.onChange();
  }

  /** Finds out who we are: whom the device knows, or the cookie, or somebody new. Another tab may be doing the same right
   *  now, so a moment later both go by what is on the device. */
  private async settle() {
    if (this.me.id) return;
    const me = this.known() ?? (await this.recall()) ?? somebody(0);
    if (!this.known()) this.write(ME, me);
    await new Promise<void>((done) => setTimeout(done, 100));
    this.me = this.known() ?? me;
  }

  /** The browser may have thrown away what this page had stored: the cookie still knows the key, and the server the
   *  rest. Throws while that cannot be found out, so that a bad connection never makes a second person of anybody. */
  private async recall(): Promise<Me | null> {
    const cookie = await fetch(COPY, { signal: AbortSignal.timeout(5000) });
    // Where there is no such address, or it stays broken, there is no copy to wait for.
    if (cookie.status === 404 || (!cookie.ok && ++this.failures > 3)) return null;
    if (!cookie.ok) throw new Error('no cookie');
    const { key } = (await cookie.json()) as { key: string | null };
    const answer = key ? await this.ask<News>('/me', { key }) : null;
    if (!key || answer?.status === 401) return null;
    if (!answer?.ok) throw new Error('no answer');
    const { at, count, rank, name, ahead } = answer.body;
    return { id: key, key, copied: true, at, count, rank, name, ahead };
  }

  /** Has the site's cookie say the same as the device: the key, or that there is none. */
  private async copy(): Promise<boolean> {
    const { key } = this.me;
    const done = await fetch(COPY, { method: 'POST', body: JSON.stringify({ key }), signal: AbortSignal.timeout(5000) }).then((a) => a.ok || a.status === 404, () => false);
    this.look();
    if (this.me.key !== key) return this.copy(); // another tab has changed it meanwhile
    if (!done) this.failures++;
    else if (key && !this.me.copied) this.become({ ...this.me, copied: true });
    return done;
  }

  // ---- On the device -------------------------------------------------------------------------------------------------

  private read<T>(name: string): T | null {
    try {
      return JSON.parse(this.store.getItem(name) ?? 'null') as T | null;
    } catch {
      return null;
    }
  }

  private write(name: string, value: unknown) {
    try {
      this.store.setItem(name, JSON.stringify(value));
    } catch {
      // Then the count lasts as long as the page.
    }
  }

  /** Writing on every tap would be wasteful, so it happens a few times a second, and less often when there is much. */
  private save() {
    if (this.saving) return;
    this.saving = true;
    setTimeout(() => this.keep(), 300 + this.taps.length / 2);
  }

  private keep(left = false) {
    this.saving = false;
    this.put(this.run, { began: this.began, saved: this.now(), left, taps: this.taps });
  }

  private put(run: string, visit: Visit) {
    if (visit.taps.length) this.write(UNSENT + run, visit);
    else this.store.removeItem(UNSENT + run);
  }

  /** What other page loads have on the device. (Only a page that opens removes what is too old: one that wakes may not
   *  see yet what was written meanwhile.) */
  private unsent(): string[] {
    const names = Array.from({ length: this.store.length }, (_, i) => this.store.key(i) ?? '');
    return names.filter((name) => name.startsWith(UNSENT) && name !== UNSENT + this.run);
  }

  private visit(name: string): Visit | null {
    const visit = this.read<Visit>(name);
    return visit?.taps && this.trim(visit.taps, visit.began).length ? visit : null;
  }

  /** Drops what is too old. The server remembers a page load for a day, and would count its taps again after that. */
  private trim(taps: Tap[], began: number) {
    while (taps.length && (taps.length > FULL || this.now() - began - taps[0]![0] > DAY)) taps.shift();
    return taps;
  }

  private recount() {
    this.others = this.unsent().reduce((n, name) => n + (this.visit(name)?.taps.length ?? 0), 0);
  }
}
