// Your count. The server decides it; this page only reports taps, keeps the unsent ones safe on the device, and shows
// the last answer plus what is still on its way.

/** ms since the page opened, x and y from the middle of the window, ms held (-1 unknown), and by what: see BY. */
export type Tap = [t: number, x: number, y: number, hold: number, by: number];
export const BY = { touch: 0, mouse: 1, pen: 2, keyboard: 3, assistive: 4 } as const;

export interface Me {
  key: string | null;
  count: number;
  rank: number | null;
  name: string | null;
  ahead: { name: string; count: number } | null;
  /** The site's cookie has a copy of the key (api/me.js). */
  copied?: boolean;
}
interface Batch {
  run: string;
  seq: number;
  /** When the page opened, on the device's clock. */
  began: number;
  taps: Tap[];
  /** It may have been sent already, so it stays as it is. Whoever sends it again, it counts once. */
  sealed?: boolean;
}
/** What a page keeps on the device until the server has answered. */
type Box = { at: number; boxes: Batch[] };
export type Say = 'follow' | 'rest' | 'full';
type Reply = { key?: string; count: number; rank: number; named: boolean; ahead: Me['ahead']; every: number; say?: Say };
export type NameError = 'taken' | 'length' | 'letters' | 'word' | 'later' | 'offline';

const MOST = 600;
const FULL_BOXES = 30;
const ME = 'trout';
const BOX = 'trout-unsent-';
const FIRST = 2500;
const COPY = '/api/me';

const nobody = (): Me => ({ key: null, count: 0, rank: null, name: null, ahead: null });

export class Count {
  me: Me;
  /** False while the server cannot be reached. */
  online = true;
  onChange: () => void = () => {};
  onSay: (say: Say | null) => void = () => {};
  /** This visit. Whoever knows it can ask for the key, so it is as random as one. */
  private readonly run = Array.from(crypto.getRandomValues(new Uint8Array(16)), (n) => 'abcdefghijklmnopqrstuvwxyz234567'[n & 31]).join('');
  private readonly boxes: Batch[] = [];
  private seq = 0;
  private every = 6000;
  private timer: ReturnType<typeof setTimeout> | null = null;
  private due = 0;
  private busy = false;
  private saving = false;
  /** What is shown never drops while the server is only making up its mind. */
  private held = 0;
  /** The trout has had enough for now: taps move it, not the number. */
  private asleep = false;
  /** Settles once it is clear whether this browser already had a key. */
  private readonly known: Promise<void>;

  constructor(
    private readonly server: string,
    private readonly store: Pick<Storage, 'getItem' | 'setItem' | 'removeItem' | 'key' | 'length'>,
    private readonly now: () => number = () => Date.now(),
    /** Since the page opened. The device's clock may be set while it is open; this one never jumps. */
    private readonly since: () => number = () => performance.now(),
  ) {
    this.me = this.read(ME) ?? nobody();
    // Taps a former visit got no answer for.
    const names = Array.from({ length: store.length }, (_, i) => store.key(i)!).filter((k) => k?.startsWith(BOX));
    for (const name of names) if (!this.adopt(name)) setTimeout(() => this.adopt(name), 21_000);
    if (this.boxes.length) this.plan(400);
    this.known = this.me.key ? this.copy() : this.recall();
  }

  /** Leaves a copy of the key in the site's cookie, once. */
  private async copy() {
    const { key, copied } = this.me;
    if (!key || copied || !(await this.keepCopy(key)) || this.me.key !== key) return;
    this.me.copied = true;
    this.write(ME, this.me);
  }

  private keepCopy(key: string | null) {
    return fetch(COPY, { method: 'POST', body: JSON.stringify({ key }), signal: AbortSignal.timeout(5000) }).then((a) => a.ok || a.status === 404, () => false);
  }

  /** The browser threw away what this page had stored: the cookie still knows the key, and the server the rest. */
  private async recall() {
    const answer = await fetch(COPY, { signal: AbortSignal.timeout(5000) }).then((a) => a.json() as Promise<{ key: string | null }>).catch(() => null);
    const key = answer?.key;
    if (!key) return;
    const found = await this.post('/me', { key }).catch(() => null);
    if (found?.status === 401) return;
    const r = found?.ok ? ((await found.json()) as Omit<Me, 'key'>) : nobody();
    this.me = { key, count: r.count, rank: r.rank, name: r.name, ahead: r.ahead, copied: true };
    this.write(ME, this.me);
    this.onChange();
  }

  /** False while another page may still be adding to them. */
  private adopt(name: string) {
    const box = this.read<Box>(name);
    const age = this.now() - (box?.at ?? 0);
    if (box?.boxes.some((b) => !b.sealed) && age >= 0 && age < 20_000) return false;
    this.store.removeItem(name);
    if (!box || age > 86_400_000) return true;
    this.boxes.unshift(...box.boxes.map((b) => ({ ...b, sealed: true })));
    this.save();
    this.onChange();
    this.plan(400);
    return true;
  }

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
      // Private windows may refuse. The count then lasts as long as the page.
    }
  }

  /** Taps not answered yet. */
  get waiting() {
    return this.boxes.reduce((n, b) => n + b.taps.length, 0);
  }

  get shown() {
    return Math.max(this.me.count + (this.asleep ? 0 : this.waiting), this.held);
  }

  tap(x: number, y: number, by: number): Tap {
    const tap: Tap = [Math.round(this.since()), Math.round(x), Math.round(y), -1, by];
    let box = this.boxes.at(-1);
    if (!box || box.sealed || box.run !== this.run || box.taps.length >= MOST) {
      box = { run: this.run, seq: ++this.seq, began: this.now() - this.since(), taps: [] };
      this.boxes.push(box);
      if (this.boxes.length > FULL_BOXES) this.boxes.shift();
    }
    box.taps.push(tap);
    if (this.held) this.held++;
    this.save();
    this.plan(this.me.key ? this.every : FIRST);
    return tap;
  }

  /** Writing on every tap would be wasteful, so it happens a few times a second. */
  private save() {
    if (this.saving) return;
    this.saving = true;
    setTimeout(() => this.keep(), 300);
  }

  private keep() {
    this.saving = false;
    if (this.boxes.length) this.write(BOX + this.run, { at: this.now(), boxes: this.boxes } satisfies Box);
    else this.store.removeItem(BOX + this.run);
  }

  private plan(wait: number) {
    const at = this.now() + wait;
    if (this.timer !== null && this.due <= at) return;
    if (this.timer !== null) clearTimeout(this.timer);
    this.due = at;
    this.timer = setTimeout(() => {
      this.timer = null;
      void this.send();
    }, wait);
  }

  /** Before the page goes away. What gets no answer is kept and sent again next time, and never counts twice. */
  leave() {
    // The next page takes these over at once. If this one comes back, it starts a new batch.
    for (const box of this.boxes) box.sealed = true;
    this.keep();
    if (this.boxes.length && !this.busy) void this.send(true);
  }

  private async send(leaving = false) {
    if (this.busy || !this.boxes.length) return;
    this.busy = true;
    // Whoever is leaving cannot wait; the same visit gets the same key anyway.
    if (!this.me.key && !leaving) await this.known;
    const box = this.boxes[0]!;
    box.sealed = true;
    const me = this.read<Me>(ME);
    // Another tab may have been given the key first.
    if (!this.me.key && me?.key) this.me = me;
    const now = Math.max(Math.round(box.run === this.run ? this.since() : this.now() - box.began), box.taps.at(-1)![0]);
    let wait = this.every;
    try {
      const answer = await this.post('/tap', { key: this.me.key, run: box.run, seq: box.seq, now, taps: box.taps }, leaving);
      this.online = true;
      if (answer.ok) {
        const r = (await answer.json()) as Reply;
        this.take(r, box);
        wait = this.every;
      } else if (answer.status === 429 || answer.status === 503) {
        const { retry } = (await answer.json().catch(() => ({}))) as { retry?: number };
        // Not everybody at the same moment.
        wait = Math.min(3600, Math.max(5, retry ?? 30)) * (1000 + 300 * Math.random());
        this.online = answer.status === 429;
      } else if (answer.status === 401) {
        // The key means nothing to the server any more: start over with what is still unsent.
        this.me = nobody();
        this.write(ME, this.me);
        wait = 500;
      } else if (answer.status === 400) this.drop(box);
      else this.online = false;
    } catch {
      this.online = false;
      wait = Math.max(wait, 10_000);
    }
    this.busy = false;
    this.keep();
    this.onChange();
    if (this.boxes.length) this.plan(this.boxes.length > 1 && this.online ? Math.min(wait, 1500) : wait);
  }

  private drop(box: Batch) {
    const i = this.boxes.indexOf(box);
    if (i >= 0) this.boxes.splice(i, 1);
  }

  private take(r: Reply, box: Batch) {
    const before = this.shown;
    this.drop(box);
    this.me = { ...this.me, key: r.key ?? this.me.key, count: r.count, rank: r.rank, name: r.named ? this.me.name : null, ahead: r.ahead };
    this.every = Math.max(2000, r.every);
    this.held = r.say === 'follow' ? before : 0;
    this.asleep = r.say === 'rest' || r.say === 'full';
    this.write(ME, this.me);
    if (r.key) void this.copy();
    this.onSay(r.say ?? null);
  }

  private post(path: string, body: unknown, keepalive = false) {
    return fetch(this.server + path, { method: 'POST', body: JSON.stringify(body), headers: { 'content-type': 'text/plain' }, keepalive, signal: AbortSignal.timeout(15_000) });
  }

  /** Puts a name on the board. Everything tapped so far is reported first. */
  async name(name: string): Promise<NameError | null> {
    if (this.boxes.length) await this.send();
    if (!this.me.key) return 'offline';
    try {
      const answer = await this.post('/name', { key: this.me.key, name });
      const r = (await answer.json()) as { name?: string; rank?: number; error?: NameError };
      if (!answer.ok) return r.error ?? 'offline';
      this.me = { ...this.me, name: r.name ?? name, rank: r.rank ?? this.me.rank };
      this.write(ME, this.me);
      this.onChange();
      return null;
    } catch {
      return 'offline';
    }
  }

  /** Deletes everything the server knows about this device, then everything the device knows. */
  async forget(): Promise<boolean> {
    if (this.me.key) {
      if (!(await this.keepCopy(null))) return false;
      this.me.copied = false;
      const done = await this.post('/forget', { key: this.me.key }).then((a) => a.ok || a.status === 401, () => false);
      if (!done) return false;
    }
    this.boxes.length = 0;
    this.held = 0;
    this.me = nobody();
    this.store.removeItem(ME);
    this.store.removeItem(BOX + this.run);
    this.onChange();
    return true;
  }

  async board(): Promise<{ top: [string, number][]; players: number; taps: number } | null> {
    return fetch(`${this.server}/board`, { signal: AbortSignal.timeout(10_000) }).then((a) => (a.ok ? a.json() : null), () => null);
  }
}
