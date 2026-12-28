// Your count. The server decides it; this page only reports taps, keeps them on the device until the server has dealt
// with them, and shows the last answer plus what is still on its way.
//
// No two taps of one page load share a time, and the server remembers how far it has counted each page load. So taps
// may be reported late, twice, or by another tab that found them on the device, and each still counts once.

/** ms since the page opened, x and y from the middle of the window, ms held (-1 unknown), and by what: see BY. */
export type Tap = [t: number, x: number, y: number, hold: number, by: number];
export const BY = { touch: 0, mouse: 1, pen: 2, keyboard: 3, assistive: 4 } as const;

export interface Me {
  key: string | null;
  /** What the key will be made from, until there is one. A browser's tabs share it, so together they are one person. */
  seed?: string;
  count: number;
  rank: number | null;
  name: string | null;
  ahead: { name: string; count: number } | null;
  /** The site's cookie has a copy of the key (api/me.js). */
  copied?: boolean;
}
/** What is on the device of one page load: when it began and when this was saved, on the device's clock, whether the
 *  page was going away, and the taps the server has not dealt with. */
type Visit = { began: number; saved: number; left: boolean; taps: Tap[] };
export type Say = 'follow' | 'rest' | 'full';
/** `upto`: the time of the last tap dealt with. Later ones are to be sent again. */
type Reply = { key?: string; upto: number; count: number; rank: number; ahead: Me['ahead']; name: string | null; every: number; say?: Say };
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

const nobody = (): Me => ({ key: null, count: 0, rank: null, name: null, ahead: null });
const random = (length: number) => Array.from(crypto.getRandomValues(new Uint8Array(length)), (n) => 'abcdefghijklmnopqrstuvwxyz234567'[n & 31]).join('');

export class Count {
  me: Me;
  /** False while the server cannot be reached. */
  online = true;
  onChange: () => void = () => {};
  onSay: (say: Say | null) => void = () => {};
  /** This page load, its taps that are not dealt with yet, and the time of the last one. */
  private run = random(16);
  private taps: Tap[] = [];
  private last = 0;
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
  private kept: boolean;
  /** It is clear that the cookie has no key for us either. */
  private asked = false;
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
    const me = this.read<Me>(ME);
    this.kept = me !== null;
    this.me = me ?? nobody();
    // The server forgets a page load after a day, and would count its taps again.
    for (const run of this.visits()) {
      const visit = this.read<Visit>(UNSENT + run);
      if (!visit?.taps?.length || this.now() - visit.began - visit.taps.at(-1)![0] > DAY) this.store.removeItem(UNSENT + run);
    }
    this.recount();
    if (this.others) this.plan(400);
    if (!this.me.key && !this.me.seed) void this.alone(() => this.report());
    else void this.alone(() => this.copy());
  }

  /** Taps not dealt with yet. */
  get waiting() {
    return this.taps.length + this.others;
  }

  get shown() {
    return Math.max(this.me.count + (this.asleep ? 0 : this.waiting), this.held);
  }

  tap(x: number, y: number, by: number): Tap {
    this.last = Math.max(Math.round(this.since()), this.last + 1);
    const tap: Tap = [this.last, Math.round(x), Math.round(y), -1, by];
    this.taps.push(tap);
    if (this.taps.length > FULL) this.taps.shift();
    if (this.held) this.held++;
    this.save();
    this.plan(this.me.key ? this.every : FIRST);
    return tap;
  }

  /** Before the page goes away. What gets no answer stays on the device, and the next page reports it. */
  leave() {
    this.keep(true);
    if (!this.talk) void this.alone(() => this.report(true));
  }

  /** Another tab has changed what is on the device, or this page comes back from the browser's memory. */
  heard(wait = this.every) {
    if (this.kept && !this.read<Me>(ME)) return this.restart(); // forgotten there
    this.learn();
    this.recount();
    this.onChange();
    if (this.waiting) this.plan(wait);
  }

  /** Puts a name on the board. What was tapped before is reported first. */
  name(name: string): Promise<NameError | null> {
    return this.alone(async () => {
      await this.report();
      if (!this.me.key || this.since() < this.shut) return 'offline';
      try {
        const answer = await this.post('/name', { key: this.me.key, name });
        const r = (await answer.json()) as { name?: string; rank?: number; error?: NameError };
        if (!answer.ok) return r.error ?? 'offline';
        this.become({ ...this.me, name: r.name ?? name, rank: r.rank ?? this.me.rank });
        this.onChange();
        return null;
      } catch {
        return 'offline';
      }
    });
  }

  /** Deletes everything the server knows about this browser, then everything the browser knows. */
  forget(): Promise<boolean> {
    return this.alone(async () => {
      if (this.since() < this.shut) return false;
      try {
        // The cookie may know somebody this page does not know of yet.
        await this.recall();
        if (!(await this.keepCopy(null))) return false;
        this.become({ ...this.me, copied: false });
        const { key, seed } = this.me;
        // Without a key there may still be somebody: the answer that brought it can have got lost.
        if (key || seed) {
          const answer = await this.post('/forget', { key, seed });
          if (!answer.ok && answer.status !== 401) return false;
        }
      } catch {
        return false;
      }
      for (const run of [this.run, ...this.visits()]) this.store.removeItem(UNSENT + run);
      this.store.removeItem(ME);
      this.restart();
      return true;
    });
  }

  async board(): Promise<{ top: [string, number][]; players: number; taps: number } | null> {
    return fetch(`${this.server}/board`, { signal: AbortSignal.timeout(10_000) }).then((a) => (a.ok ? a.json() : null), () => null);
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
    const { run } = this;
    let wait = this.every;
    if (this.since() >= this.shut)
      try {
        // Whoever is leaving cannot wait for the cookie.
        if (!leaving) await this.recall();
        this.learn();
        const next = this.next();
        if (next && (this.me.key || this.me.seed || this.asked)) {
          if (!this.me.key && !this.me.seed) this.become({ ...this.me, seed: random(26) });
          const { key, seed } = this.me;
          const to = next.taps.at(-1)![0];
          const now = Math.max(Math.round(this.now() - next.began), to);
          const answer = await this.post('/tap', { key, seed, run: next.run, now, taps: next.taps }, leaving);
          const r = answer.ok ? ((await answer.json()) as Reply) : null;
          if (run !== this.run) return; // forgotten meanwhile, in another tab
          this.online = answer.ok || [400, 401, 429].includes(answer.status);
          if (r) {
            this.take(r, next.run);
            await this.copy();
            // It took everything, and there is more than what was tapped just now.
            const more = this.next();
            wait = r.upto >= to && more && (more.run !== this.run || more.taps.length === MOST) ? 1500 : this.every;
          } else if (answer.status === 401) {
            // The key means nothing to the server any more: start over with what is still unsent.
            this.become(nobody());
            this.asked = true;
            wait = 500;
          } else if (answer.status === 400) this.drop(next.run, to);
        }
      } catch {
        this.online = false;
        wait = Math.max(wait, 10_000);
      }
    this.onChange();
    if (this.waiting || !(this.me.key || this.me.seed || this.asked)) this.plan(wait);
  }

  /** What to report next: taps other page loads left behind, then our own. */
  private next(): (Pick<Visit, 'began' | 'taps'> & { run: string }) | null {
    for (const run of this.visits()) {
      const visit = this.read<Visit>(UNSENT + run);
      // Another tab may be adding to them right now, and then it reports them itself.
      if (visit && (visit.left || Math.abs(this.now() - visit.saved) > 10_000)) return { run, began: visit.began, taps: visit.taps.slice(0, MOST) };
    }
    return this.taps.length ? { run: this.run, began: this.now() - this.since(), taps: this.taps.slice(0, MOST) } : null;
  }

  private take(r: Reply, run: string) {
    const before = this.shown;
    this.drop(run, r.upto);
    const key = r.key ?? this.me.key;
    // (Two tabs' answers may overtake each other, but the server never counts down.)
    this.become({ key, seed: key ? undefined : this.me.seed, count: Math.max(r.count, this.me.count), rank: r.rank, name: r.name, ahead: r.ahead, copied: this.me.copied });
    this.every = Math.max(2000, r.every);
    this.held = r.say === 'follow' ? before : 0;
    this.asleep = r.say === 'rest' || r.say === 'full';
    this.onSay(r.say ?? null);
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

  private async post(path: string, body: unknown, keepalive = false) {
    const answer = await fetch(this.server + path, { method: 'POST', body: JSON.stringify(body), headers: { 'content-type': 'text/plain' }, keepalive, signal: AbortSignal.timeout(15_000) });
    // Too much, or in trouble: left alone for as long as it asks.
    if (answer.status === 429 || answer.status >= 500) {
      const { retry, error } = (await answer.clone().json().catch(() => ({}))) as { retry?: number; error?: string };
      // (Not everybody back at the same moment.)
      if (!error) this.shut = this.since() + Math.min(3600, Math.max(5, retry ?? 30)) * (1000 + 300 * Math.random());
    }
    return answer;
  }

  // ---- Who this is ---------------------------------------------------------------------------------------------------

  /** The browser may have thrown away what this page had stored: the cookie still knows the key, and the server the
   *  rest. Throws while that cannot be found out, so that a bad connection never makes a second person of anybody. */
  private async recall() {
    if (this.me.key || this.me.seed || this.asked) return;
    const { run } = this;
    const answer = await fetch(COPY, { signal: AbortSignal.timeout(5000) });
    // Where there is no such address, or it stays broken, there is no copy to wait for.
    const none = answer.status === 404 || (!answer.ok && ++this.failures > 3);
    if (!answer.ok && !none) throw new Error('no cookie');
    const { key } = none ? { key: null } : ((await answer.json()) as { key: string | null });
    if (key) {
      const found = await this.post('/me', { key });
      if (!found.ok && found.status !== 401) throw new Error('no answer');
      if (found.ok) {
        const { count, rank, name, ahead } = (await found.json()) as Omit<Me, 'key'>;
        if (run === this.run) this.become({ key, count, rank, name, ahead, copied: true });
      }
    }
    this.asked = true;
  }

  /** Leaves a copy of the key in the site's cookie, once. */
  private async copy() {
    const { key, copied } = this.me;
    if (!key || copied || this.failures > 3) return;
    if (!(await this.keepCopy(key))) this.failures++;
    else if (this.me.key === key) this.become({ ...this.me, copied: true });
  }

  private keepCopy(key: string | null) {
    return fetch(COPY, { method: 'POST', body: JSON.stringify({ key }), signal: AbortSignal.timeout(5000) }).then((a) => a.ok || a.status === 404, () => false);
  }

  private become(me: Me) {
    this.me = me;
    this.kept = this.write(ME, me);
  }

  /** What another tab has found out since. */
  private learn() {
    const me = this.read<Me>(ME);
    if (!me) return;
    this.kept = true;
    if (me.key !== this.me.key || me.count >= this.me.count) this.me = me;
  }

  /** Nobody again, as when the page was first opened. */
  private restart() {
    this.run = random(16);
    this.taps = [];
    this.me = nobody();
    this.kept = false;
    this.asked = true;
    this.held = 0;
    this.asleep = false;
    this.recount();
    this.onChange();
  }

  // ---- On the device -------------------------------------------------------------------------------------------------

  private read<T>(name: string): T | null {
    try {
      return JSON.parse(this.store.getItem(name) ?? 'null') as T | null;
    } catch {
      return null;
    }
  }

  private write(name: string, value: unknown): boolean {
    try {
      this.store.setItem(name, JSON.stringify(value));
      return true;
    } catch {
      return false; // then the count lasts as long as the page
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
    this.put(this.run, { began: this.now() - this.since(), saved: this.now(), left, taps: this.taps });
  }

  private put(run: string, visit: Visit) {
    if (visit.taps.length) this.write(UNSENT + run, visit);
    else this.store.removeItem(UNSENT + run);
  }

  /** The other page loads that have taps on the device. */
  private visits(): string[] {
    const names = Array.from({ length: this.store.length }, (_, i) => this.store.key(i) ?? '');
    return names.filter((name) => name.startsWith(UNSENT) && name !== UNSENT + this.run).map((name) => name.slice(UNSENT.length));
  }

  private recount() {
    this.others = this.visits().reduce((n, run) => n + (this.read<Visit>(UNSENT + run)?.taps?.length ?? 0), 0);
  }
}
