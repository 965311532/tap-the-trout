// Your count. The server decides it; this page only reports taps, keeps them on the device until the server has dealt
// with them, and shows what the server last said plus the taps that are not in it.
//
// No two taps of one page load share a time, and every answer says up to which tap of each page load it goes. So taps may
// be reported late, twice, or by another tab that found them on the device, and each counts once, here and there.
//
// A browser is one person, known by a key it makes for itself. Its tabs see what the others write a moment late. So each
// page load writes a record of its own and nobody else's, until it is final, and the record says whose it is: nothing that
// comes late undoes what came after, or passes from somebody forgotten to whoever comes next.

/** ms since the page opened, x and y from the middle of the window, ms held (-1 unknown), and by what: see BY. */
export type Tap = [t: number, x: number, y: number, hold: number, by: number];
export const BY = { touch: 0, mouse: 1, pen: 2, keyboard: 3, assistive: 4 } as const;

type Top = [string, number][];
export type Cup = { code: string; top: Top };
export type CupAction = 'list' | 'join' | 'create' | 'leave';
type Month = { top: Top; month: number; count: number; rank: number };
type Cups = { month: number; cups: Cup[] };
/** What the server says of somebody: when, on its own clock and never twice at the same time; the count, and up to which tap
 *  of each page load it goes; and how long to wait before the next report. */
type News = {
  serial?: number;
  at: number;
  count: number;
  done: Record<string, number>;
  rank: number | null;
  name: string | null;
  ahead: { name: string; count: number } | null;
  every: number;
};
/** What a page load has on the device: whose it is (empty: not known yet), the server's last news, when the cookie got its
 *  copy of the key, its taps not dealt with, when it began, when this was written, and whether that was for the last time.
 *  Those times are on the device's clock. */
type Load = { key: string; news: News; copied: number; taps: Tap[]; began: number; saved: number; final: boolean };
export type Say = 'follow' | 'rest' | 'full';
export type NameError = 'taken' | 'length' | 'letters' | 'word' | 'later' | 'offline';

/** Empty: whoever it was has been forgotten. Missing: the browser may have thrown it away, and the cookie still know. */
const KEY = 'trout';
const LOAD = 'trout-';
const COPY = '/api/me';
/** Taps in one report. */
const MOST = 600;
/** Taps kept: as many as can count in a day. */
const FULL = 20_000;
const MINUTE = 60_000;
const DAY = 86_400_000;

const random = (length: number) => Array.from(crypto.getRandomValues(new Uint8Array(length)), (n) => 'abcdefghijklmnopqrstuvwxyz234567'[n & 31]).join('');
/** Before the server has said anything. (The first answer is to come soon.) */
const nothing: News = { at: 0, count: 0, done: {}, rank: null, name: null, ahead: null, every: 2500 };

export class Count {
  readonly ready: Promise<void>;
  /** What the server last said of us. */
  me = nothing;
  /** False while the server cannot be reached. */
  online = true;
  onChange: () => void = () => {};
  onSay: (say: Say | null) => void = () => {};
  /** Who this browser is. Empty: not known yet. */
  private key = '';
  /** This page load, when it began, its taps that are not dealt with yet, and the time of the last one. */
  private run = random(16);
  private began: number;
  private taps: Tap[] = [];
  private last = 0;
  /** When the site's cookie got its copy of the key (api/me.js). */
  private copied = 0;
  /** Taps of other page loads: left on the device, or being made in another tab right now. */
  private others = 0;
  private timer: ReturnType<typeof setTimeout> | null = null;
  private due = 0;
  /** Nothing goes out before this: the server asked for a pause. */
  private shut = 0;
  /** What is being said to the server right now. */
  private talk: Promise<void> | null = null;
  private saving = false;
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
    this.began = this.now() - this.since();
    if (this.sure()) this.key = this.known();
    this.keep();
    // Only a page that opens clears away what nobody needs: one that wakes may not see yet what was written meanwhile. Nor
    // does this one see what is just being written, so it leaves alone what may still be in use.
    const needed = this.loads().flatMap(({ run, taps, saved }) => (taps.length || Math.abs(this.now() - saved) < 10 * MINUTE ? LOAD + run : []));
    for (const name of this.names()) if (!needed.includes(name)) this.store.removeItem(name);
    this.ready = this.alone(() => this.report());
  }

  /** Taps not dealt with yet. */
  get waiting() {
    return this.taps.length + this.others;
  }

  get shown() {
    return Math.max(this.me.count + (this.asleep ? 0 : this.waiting), this.held);
  }

  /** `at`: when it landed, on the clock of `since`. The page may get round to it only a little later. */
  tap(x: number, y: number, by: number, at = this.since()): Tap {
    // The device has slept, or its clock was set. What was tapped before keeps its age.
    if (Math.abs(this.now() - this.since() - this.began) > MINUTE) this.hand();
    this.last = Math.max(Math.round(at), this.last + 1);
    const tap: Tap = [this.last, Math.round(x), Math.round(y), -1, by];
    this.taps.push(tap);
    if (this.taps.length > FULL) this.taps.shift();
    if (this.held) this.held++;
    this.save();
    this.plan(this.me.every);
    return tap;
  }

  /** Before the page goes away. What gets no answer stays on the device, and the next page reports it. */
  leave() {
    this.hand();
    if (!this.talk) void this.alone(() => this.report(true));
  }

  /** Another tab has changed what is on the device, or this page was away and is back. */
  heard(wait = this.me.every) {
    this.look();
    if (this.waiting || !this.key) this.plan(wait);
  }

  /** Puts a name on the board. What was tapped before is reported first. */
  name(name: string): Promise<NameError | null> {
    return this.alone(async () => {
      await this.report();
      const { key } = this;
      try {
        const { ok, body } = await this.ask<News & { error?: NameError }>('/name', { key, name });
        if (!ok || key !== this.key) return body.error ?? 'offline';
        this.learn(body);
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
        const { key } = this;
        // Another tab may hear of it before this one, and what is tapped there from then on is somebody else's.
        const all = this.names();
        const { ok } = await this.ask('/forget', { key });
        if (ok) await this.renew(key, all);
        return ok && (await this.copy());
      } catch {
        return false;
      }
    });
  }

  async board(): Promise<{ top: [string, number][]; players: number; taps: number } | null> {
    const answer = await this.ask<{ top: [string, number][]; players: number; taps: number }>('/board').catch(() => null);
    return answer?.ok ? answer.body : null;
  }

  /** Bring this page's taps up to date before reading an uncached competition. */
  month() {
    return this.competition<Month>('/month', {});
  }

  cups(action: CupAction, code?: string) {
    return this.competition<Cups>('/cups', { action, code });
  }

  private competition<T>(path: string, args: object) {
    return this.alone(async () => {
      try {
        await this.report();
        const key = this.key;
        if (key) {
          const result = await this.ask<T & { error?: string }>(path, { ...args, key });
          this.look();
          if (key === this.key) {
            if (result.ok) return result.body;
            if (result.status === 404) return 'gone';
            if (result.body.error) return result.body.error;
          }
        }
      } catch {
        // The player can retry. A join that already reached the server is idempotent.
      }
      return 'offline';
    });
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
    this.timer = setTimeout(async () => {
      await this.moment();
      this.timer = null;
      void this.alone(() => this.report());
    }, at - this.since());
  }

  /** Reports the oldest taps that are not dealt with. */
  private async report(leaving = false): Promise<void> {
    if (this.since() < this.shut) return this.plan(0);
    let wait = this.me.every;
    try {
      await this.settle();
      this.look();
      const { key } = this;
      const next = key && this.next();
      if (next) {
        const { run, now, taps } = next;
        const to = taps.at(-1)![0];
        const { ok, status, body } = await this.ask<News & { say?: Say }>('/tap', { key, run, now: Math.max(Math.round(now), to), taps }, leaving);
        this.online = status < 500;
        // By now another tab may have had us forgotten: then this answer is not for us.
        if (key === this.key) {
          if (ok) {
            this.take(body);
            // It took everything, and there is more than what was tapped just now.
            const more = this.next();
            wait = body.done[run]! >= to && more && (more.run !== this.run || more.taps.length === MOST) ? 1500 : this.me.every;
          } else if (status === 410) await this.renew(key); // it has
          else if (status === 400) {
            // It cannot read them: as good as dealt with.
            this.me = { ...this.me, done: { ...this.me.done, [run]: to } };
            this.keep();
          }
        }
      }
      // (A cookie lasts 400 days at most.)
      if (this.me.at && this.now() - this.copied > 30 * DAY && this.failures < 4) await this.copy();
    } catch {
      this.online = false;
      wait = Math.max(wait, 10_000);
    }
    this.onChange();
    if (this.waiting || !this.key) this.plan(wait);
  }

  /** What to report next: taps other page loads left behind, then our own. */
  private next(): { run: string; now: number; taps: Tap[] } | null {
    for (const { run, taps, began, saved, final } of this.loads())
      // Another tab may be adding to them right now, and then it reports them itself.
      if (taps.length && (final || Math.abs(this.now() - saved) > 10_000)) return { run, now: this.now() - began, taps: taps.slice(0, MOST) };
    return this.taps.length ? { run: this.run, now: this.since(), taps: this.taps.slice(0, MOST) } : null;
  }

  private take({ say, ...news }: News & { say?: Say }) {
    this.held = say === 'follow' ? this.shown : 0;
    this.asleep = say === 'rest' || say === 'full';
    this.learn(news);
    this.onSay(say ?? null);
  }

  private learn(news: News) {
    this.me = this.later(this.me, news);
    this.keep();
  }

  /** An answer may have been overtaken by a later one, given to another tab. The server forgets a page load after forty
   *  others: what the earlier of the two says of it holds as long as its record is there. */
  private later(a: News, b: News): News {
    const [old, last] = b.at > a.at ? [a, b] : [b, a];
    const left = Object.entries(old.done).filter(([run]) => !(run in last.done) && this.store.getItem(LOAD + run));
    return { ...last, done: { ...last.done, ...Object.fromEntries(left) } };
  }

  /** Says something to the server. Throws where that does not work, or the server has asked for a pause. */
  private async ask<T>(path: string, body?: object, keepalive = false): Promise<{ ok: boolean; status: number; body: T }> {
    if (this.since() < this.shut) throw new Error('not yet');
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
      this.shut = Math.max(this.shut, this.since() + (seconds + Math.random() * Math.min(60, seconds * 0.3)) * 1000);
    }
    return { ok, status, body: said };
  }

  // ---- Who this is ---------------------------------------------------------------------------------------------------

  /** Whom the device knows. Empty: nobody. */
  private known(): string {
    return /^[a-z2-7]{26}$/.exec(this.store.getItem(KEY) ?? '')?.[0] ?? '';
  }

  /** Whether a page has gone by that already. Otherwise it may be one of two that are being made right now. */
  private sure(): boolean {
    const key = this.known();
    return key !== '' && this.names().some((name) => this.read(name)?.key === key);
  }

  /** Goes by what is on the device: another tab may have had us forgotten, or have heard something later. */
  private look() {
    if (this.key && this.known() !== this.key) this.part();
    for (const { news, copied } of this.loads()) {
      this.me = this.later(this.me, news);
      this.copied = Math.max(this.copied, copied);
    }
    this.taps = this.open(this.run, this.taps, this.began);
    this.others = this.loads().reduce((n, { taps }) => n + taps.length, 0);
    this.onChange();
  }

  /** From here on nobody, until `settle` finds out who. What was tapped before goes with whom it was tapped by. */
  private part() {
    this.store.removeItem(LOAD + this.run);
    [this.key, this.me, this.copied, this.held, this.asleep] = ['', nothing, 0, 0, false];
    this.afresh();
  }

  /** Somebody has been forgotten: nothing of theirs stays on the device, and whoever taps on is somebody new. */
  private async renew(key: string, records: string[] = []) {
    if (key === this.key) this.part();
    this.look();
    await this.moment();
    // (Unless another tab has seen to it.)
    if (this.known() === key) this.store.setItem(KEY, '');
    for (const name of this.names()) if (records.includes(name) || this.read(name)?.key === key) this.store.removeItem(name);
    this.look();
  }

  /** Finds out who we are: whom the device knows, or the cookie, or somebody new. */
  private async settle() {
    if (this.key) return;
    const found = this.store.getItem(KEY) === null ? await this.recall() : null;
    if (!this.known()) await this.moment();
    // (Unless they have been forgotten meanwhile.)
    const back = this.store.getItem(KEY) === null ? found : null;
    if (!this.known()) this.store.setItem(KEY, back?.key ?? random(26));
    // Two tabs that open at the same moment may both make somebody. A second later both go by what is on the device, and
    // until then what is tapped is nobody's.
    if (!back && !this.sure()) await this.moment(1000);
    this.key = this.known();
    if (found && found.key === this.key) [this.me, this.copied] = [found.news, this.now()];
    this.keep();
  }

  /** Whoever reports, or says who this browser is, listens first: a page that was away hears only now what others have
   *  written. One that nods off while it listens begins again. (After a short while only once: in the background every
   *  timer is that late.) */
  private async moment(ms = 500) {
    for (let left = ms, again = true; left > 0; left -= 100) {
      const from = this.now();
      await new Promise((done) => setTimeout(done, 100));
      const took = this.now() - from;
      if (took > 1500 || (again && took > 300)) [left, again] = [ms + 100, took > 1500];
    }
  }

  /** The browser may have thrown away what this page had stored: the cookie still has the key, and the server the rest.
   *  Throws while that cannot be found out, so that a bad connection never makes a second person of anybody. */
  private async recall(): Promise<{ key: string; news: News } | null> {
    const cookie = await fetch(COPY, { signal: AbortSignal.timeout(5000) });
    // If it stays broken, there is no copy to wait for.
    if (!cookie.ok && ++this.failures > 3) return null;
    if (!cookie.ok) throw new Error('no cookie');
    const { key } = (await cookie.json()) as { key: string | null };
    if (!key) return null;
    const { ok, status, body } = await this.ask<News>('/me', { key });
    if (!ok && status !== 404) throw new Error('no answer');
    return ok ? { key, news: body } : null;
  }

  /** Has the site's cookie say the same as the device. */
  private async copy(): Promise<boolean> {
    await this.moment();
    const key = this.store.getItem(KEY);
    // The browser has just thrown it away: only the cookie still knows.
    if (key === null) return false;
    const done = await fetch(COPY, { method: 'POST', body: JSON.stringify({ key: key || null }), signal: AbortSignal.timeout(5000) }).then((a) => a.ok, () => false);
    if (this.store.getItem(KEY) !== key) return this.copy(); // another tab has changed it meanwhile
    if (!done) this.failures++;
    else if (key && key === this.key) this.copied = this.now();
    return done;
  }

  // ---- On the device -------------------------------------------------------------------------------------------------

  private read(name: string): Load | null {
    try {
      return JSON.parse(this.store.getItem(name) ?? 'null') as Load | null;
    } catch {
      return null;
    }
  }

  /** Writing on every tap would be wasteful, so it happens a few times a second, and less often when there is much. */
  private save() {
    if (this.saving) return;
    this.saving = true;
    setTimeout(() => this.keep(), 300 + this.taps.length / 2);
  }

  /** Writes down what this page knows, with what others have written meanwhile. Says whether there was room for it. */
  private keep(final = false): boolean {
    this.saving = false;
    this.look();
    const { key, me: news, copied, taps, began } = this;
    const load: Load = { key, news, copied, taps, began, saved: this.now(), final };
    let room = true;
    try {
      if (taps.length || news.at) this.store.setItem(LOAD + this.run, JSON.stringify(load));
      else this.store.removeItem(LOAD + this.run);
    } catch {
      room = false;
    }
    // By that news the taps in these are dealt with, and nobody writes them any more.
    for (const { run, taps, final } of this.loads()) if (final && !taps.length) this.store.removeItem(LOAD + run);
    return room;
  }

  /** What was tapped so far goes into a final record, for whoever finds it, and this page goes on as another page load.
   *  (Where there is no room for that, it keeps its taps, if it has any.) */
  private hand() {
    if (this.keep(true) || !this.taps.length) this.afresh();
    this.look();
  }

  private afresh() {
    [this.run, this.began, this.taps] = [random(16), this.now() - this.since(), []];
  }

  /** The records of other page loads. */
  private names(): string[] {
    const names = Array.from({ length: this.store.length }, (_, i) => this.store.key(i) ?? '');
    return names.filter((name) => name.startsWith(LOAD) && name !== LOAD + this.run);
  }

  /** Those of whoever we are, the oldest first, each with the taps that are still to be dealt with. */
  private loads(): (Load & { run: string })[] {
    const loads = this.names().flatMap((name) => {
      const run = name.slice(LOAD.length);
      const load = this.read(name);
      return load?.taps && (!load.key || load.key === this.key) ? { ...load, run, taps: this.open(run, load.taps, load.began) } : [];
    });
    return loads.sort((a, b) => a.began - b.began);
  }

  /** The taps of a page load that are still to be dealt with. The server remembers it for a day, and would count them again
   *  after that. */
  private open(run: string, taps: Tap[], began: number): Tap[] {
    const upto = this.me.done[run] ?? -1;
    return taps.filter(([t]) => t > upto && this.now() - began - t <= DAY);
  }
}
