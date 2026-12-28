// The page's side of the count: nothing tapped is lost, nothing is counted twice, and one browser is one person.
import assert from 'node:assert/strict';
import { AsyncLocalStorage } from 'node:async_hooks';
import { afterEach, beforeEach, test } from 'node:test';
import { Count } from '../src/count.ts';

type Body = { key: string; run: string; now: number; taps: number[][]; name: string };
type Person = { count: number; name: string | null; runs: Map<string, { upto: number; seen: number }> };
const HOUR = 3_600_000;
const settle = async () => {
  do for (let i = 0; i < 8; i++) await new Promise((done) => setImmediate(done));
  while ([...device.tabs].some((tab) => !tab.asleep && tab.late.length));
};

/** Time that moves only when told to, from one thing that is due to the next, each with all that follows from it. */
class Clock {
  now = 1_800_000_000_000;
  private due: { at: number; work: () => void; id: number }[] = [];
  private id = 0;
  set = (work: () => void, ms = 0) => {
    const timer = { at: this.now + Math.max(1, ms), work, id: ++this.id };
    const after = this.due.findIndex(({ at }) => at > timer.at);
    this.due.splice(after < 0 ? this.due.length : after, 0, timer);
    return timer.id;
  };
  clear = (id: number) => void (this.due = this.due.filter((timer) => timer.id !== id));
  async pass(ms: number) {
    const end = this.now + ms;
    for (await settle(); this.due[0] && this.due[0].at <= end; await settle()) {
      const { at, work } = this.due.shift()!;
      this.now = Math.max(this.now, at);
      work();
    }
    this.now = end;
  }
}

/** An open page. Asleep, in the browser's memory or on a locked phone, it does nothing; what happens is there when it wakes.
 *  Gone, it never does anything again. */
type Tab = { count: Count; copy: Map<string, string>; writing: Map<string, number>; asleep: boolean; gone: boolean; late: (() => void)[] };
const page = new AsyncLocalStorage<Tab | undefined>();
const as = (tab: Tab | undefined, work: () => void) => {
  if (tab && (tab.asleep || tab.late.length)) tab.late.push(work);
  else if (!tab?.gone) page.run(tab, work);
};
/** Awake again, a page does what has come meanwhile, one thing after the other, each with all that follows from it at once. */
const catchUp = (tab: Tab) => {
  if (tab.asleep || tab.gone || !tab.late.length) return;
  page.run(tab, tab.late[0]!);
  setImmediate(() => {
    tab.late.shift();
    catchUp(tab);
  });
};

/** What a browser keeps for the site. A tab sees what the others write a moment later, and is told so. */
class Device {
  /** That moment, in ms. */
  lag = 0;
  /** A page that is asleep is told only when it wakes. Browsers differ in whether it could see the change before that. */
  seesAsleep = false;
  /** How often something was written. */
  writes = 0;
  /** Which tab writes a record, and which records are final. Whoever breaks that is noted here, and fails the test. */
  owners = new Map<string, Tab>();
  final = new Set<string>();
  broken: string[] = [];
  map = new Map<string, string>();
  tabs = new Set<Tab>();
  cookie: string | null = null;
  view(tab: Tab) {
    const { map, tabs } = this;
    const { copy, writing } = tab;
    const put = (into: Map<string, string>, k: string, v: string | null) => (v === null ? into.delete(k) : into.set(k, v));
    const write = (k: string, v: string | null) => {
      if (tab.gone || (copy.get(k) ?? null) === v) return;
      this.writes++;
      if (v !== null && k.startsWith('trout-')) {
        if ((this.owners.get(k) ?? tab) !== tab) this.broken.push(`${k} is somebody else's`);
        if (this.final.has(k)) this.broken.push(`${k} was final`);
        this.owners.set(k, tab);
        if (JSON.parse(v).final) this.final.add(k);
      }
      put(copy, k, v);
      writing.set(k, (writing.get(k) ?? 0) + 1);
      const tell = () => {
        for (const other of tabs) {
          // Whoever has just written this too does not see it: theirs arrives later.
          const see = () => other.writing.get(k) || put(other.copy, k, map.get(k) ?? null);
          if (other === tab) continue;
          if (this.seesAsleep) see();
          as(other, () => {
            see();
            other.count.heard();
          });
        }
      };
      const arrive = () => {
        writing.set(k, writing.get(k)! - 1);
        put(map, k, v);
        if (this.lag) tell();
        else setImmediate(tell);
      };
      if (this.lag) clock.set(arrive, this.lag);
      else arrive();
    };
    return {
      get length() {
        return copy.size;
      },
      key: (i: number) => [...copy.keys()][i] ?? null,
      getItem: (k: string) => copy.get(k) ?? null,
      setItem: (k: string, v: string) => write(k, v),
      removeItem: (k: string) => write(k, null),
    };
  }
  get key() {
    return this.map.get('trout') ?? null;
  }
  /** Taps on it that the server has not dealt with, as far as the pages know. */
  get unsent() {
    const loads = [...this.map].flatMap(([k, v]) => (k.startsWith('trout-') ? [{ run: k.slice(6), ...JSON.parse(v) }] : []));
    const { done } = loads.reduce((last, { news }) => (news.at > last.at ? news : last), { at: 0, done: {} });
    return loads.reduce((n, { run, taps }) => n + taps.filter(([t]: [number]) => t > (done[run] ?? -1)).length, 0);
  }
}

/** An honest server: one person per key, every tap once. `before` and `after` say what the connection does. */
class Server {
  people = new Map<string, Person>();
  forgotten = new Set<string>();
  bodies: Body[] = [];
  asked = 0;
  /** How often the cookie was read, and what it was given. */
  looks = 0;
  copies: (string | null)[] = [];
  private said = 0;
  before: (path: string) => unknown = () => {};
  after: (path: string) => unknown = () => {};
  refuse: { status: number; retry: number } | null = null;
  say: string | undefined;
  /** Taps it deals with at once. */
  most = Infinity;
  /** Taps it counts of those. */
  counts = true;
  /** Page loads it remembers of somebody. */
  keeps = 40;

  fetch = async (url: string, init?: { body?: string }) => {
    const path = url.replace('https://count', '');
    await this.before(path);
    const answer = this.answer(path, init?.body === undefined ? null : JSON.parse(init.body));
    await this.after(path);
    return answer;
  };

  private answer(path: string, body: Body | null) {
    if (path === '/api/me') {
      if (!body) return this.looks++, Response.json({ key: device.cookie });
      this.copies.push(body.key);
      device.cookie = body.key;
      return new Response(null, { status: 204 });
    }
    this.asked++;
    if (path === '/tap') this.bodies.push(body!);
    if (this.refuse) return Response.json({ retry: this.refuse.retry }, { status: this.refuse.status });
    const at = clock.now;
    if (path === '/board') return Response.json({ top: [], players: this.people.size, taps: this.total });
    const { key } = body!;
    let person = this.people.get(key);
    if (path === '/forget') return this.people.delete(key), this.forgotten.add(key), Response.json({});
    if (!person && path !== '/tap') return Response.json({}, { status: 404 });
    if (!person && this.forgotten.has(key)) return Response.json({}, { status: 410 });
    if (!person) this.people.set(key, (person = { count: 0, name: null, runs: new Map() }));
    if (path === '/name') person.name = body!.name;
    // It remembers a page load for 25 hours.
    for (const [run, { seen }] of person.runs) if (at - seen >= 25 * HOUR) person.runs.delete(run);
    const say = () => {
      const { count, name, runs } = person;
      const done = Object.fromEntries([...runs].map(([run, { upto }]) => [run, upto]));
      return { at: (this.said = Math.max(at, this.said + 1)), count, done, rank: 3, name, ahead: { name: 'Luca', count: 640 }, every: 6000 };
    };
    if (path !== '/tap') return Response.json(say());
    let upto = person.runs.get(body!.run)?.upto ?? -1;
    for (const [t] of body!.taps.filter(([t]) => t! > upto).slice(0, this.most)) {
      upto = t!;
      if (this.counts) person.count++;
    }
    person.runs.delete(body!.run);
    person.runs.set(body!.run, { upto, seen: at });
    if (person.runs.size > this.keeps) person.runs.delete([...person.runs.keys()][0]!);
    return Response.json({ ...say(), say: this.say });
  }

  get total() {
    return [...this.people.values()].reduce((n, p) => n + p.count, 0);
  }
}

let clock: Clock;
let device: Device;
let server: Server;
let jump = 0;
/** Opens the page in a tab. */
const open = () => {
  const start = clock.now;
  const tab = { copy: new Map(device.map), writing: new Map(), asleep: false, gone: false, late: [] as (() => void)[] } as unknown as Tab;
  device.tabs.add(tab);
  const c = page.run(tab, () => new Count('https://count', device.view(tab) as never, () => clock.now + jump, () => clock.now - start));
  for (const does of ['tap', 'leave', 'heard', 'name', 'forget', 'board'] as const) {
    const work = c[does] as (...a: unknown[]) => unknown;
    Object.assign(c, { [does]: (...a: unknown[]) => page.run(tab, () => work.apply(c, a)) });
  }
  tab.count = c;
  return c;
};
/** Whether the page has found out who it is. */
const knows = (c: Count) => (c as unknown as { key: string }).key !== '';
const tabOf = (c: Count) => [...device.tabs].find((tab) => tab.count === c)!;
/** The page is gone. What it has sent or written is on its way. */
const close = (c: Count) => {
  const tab = tabOf(c);
  tab.gone = true;
  device.tabs.delete(tab);
};
/** The page is hidden and put to sleep, and wakes up again. */
const sleep = (c: Count) => {
  c.leave();
  tabOf(c).asleep = true;
};
const wake = (c: Count) => {
  const tab = tabOf(c);
  tab.asleep = false;
  c.heard(400);
  catchUp(tab);
};
const taps = async (c: Count, n: number, gap = 100) => {
  for (let i = 0; i < n; i++) {
    c.tap(10 + i, 5, 0);
    await clock.pass(gap);
  }
};
const pass = (ms: number) => clock.pass(ms);
/** "Forget me", and the moment it takes. */
const forget = async (c: Count) => {
  const done = c.forget();
  await pass(300);
  return done;
};
/** A door in the connection: what goes through `path` waits until it is opened. */
const door = (path: string) => {
  let go = () => {};
  const opened = new Promise<void>((done) => (go = done));
  return { wait: (p: string) => (p === path ? opened : undefined), open: () => go() };
};
const network = () => {
  throw new TypeError('network');
};

const begin = () => {
  clock = new Clock();
  jump = 0;
  device = new Device();
  server = new Server();
  // Time, and the answers of the server, reach only pages that are awake.
  const { set, clear } = clock;
  const later = (work: () => void, ms: number) => {
    const tab = page.getStore();
    return set(() => as(tab, work), ms);
  };
  const fetch = (url: string, init: { signal?: AbortSignal; body?: string }) => {
    if (!init.signal) throw new Error('This could take for ever.');
    const tab = page.getStore();
    return new Promise((yes, no) => server.fetch(url, init).then((a) => as(tab, () => yes(a)), (e) => as(tab, () => no(e))));
  };
  Object.assign(globalThis, { setTimeout: later, clearTimeout: clear, fetch });
};
beforeEach(begin);
afterEach(() => assert.deepEqual(device.broken, []));

test('the count is the answer plus what is still on its way, and the cookie gets a copy of the key', async () => {
  const c = open();
  await pass(2000);
  await taps(c, 5);
  assert.equal(c.shown, 5);
  await pass(4000);
  assert.equal(server.total, 5);
  const { key } = device;
  await taps(c, 3);
  assert.equal(c.shown, 8);
  await pass(8000);
  assert.deepEqual(server.bodies.map((b) => [b.key, b.taps.length]), [[key, 5], [key, 3]]);
  // The page is told when there is something new to show.
  let seen: unknown[] = [];
  c.onChange = () => (seen = [c.shown, c.me.count, c.online]);
  await taps(c, 1);
  await pass(8000);
  assert.deepEqual(seen, [9, 9, true]);
  server.before = network;
  await taps(c, 1);
  await pass(8000);
  assert.deepEqual(seen, [10, 9, false]);
  server.before = () => {};
  await pass(12_000);
  assert.deepEqual(seen, [10, 10, true]);
  assert.ok(server.bodies.every((b) => b.taps.at(-1)![0]! <= b.now));
  assert.deepEqual([c.shown, device.unsent, device.cookie], [10, 0, key]);
});

test('whoever only looks is nobody yet, and asks for nothing', async () => {
  const c = open();
  await pass(60_000);
  c.leave();
  await pass(1000);
  assert.deepEqual([server.asked, server.looks, server.copies, device.cookie, [...device.map.keys()]], [0, 1, [], null, ['trout']]);
});

test('every tap has a time of its own, also of fingers landing together', async () => {
  const c = open();
  for (let i = 0; i < 4; i++) c.tap(i, i, 0);
  await pass(4000);
  assert.equal(server.total, 4);
});

test('whoever keeps tapping is counted meanwhile, and what has piled up goes faster than what is new', async () => {
  const c = open();
  await taps(c, 200);
  assert.ok(server.total > 130 && server.bodies.length <= 4, `${server.total} taps in ${server.bodies.length} reports`);
  server.before = network;
  for (let i = 0; i < 2000; i++) c.tap(1, 1, 0);
  await pass(20_000);
  server.before = () => {};
  // An answer takes a moment, and the tapping goes on.
  server.after = () => new Promise((done) => clock.set(done as () => void, 300));
  await taps(c, 180);
  assert.ok(server.total > 2300, `${server.total} taps`);
});

test('a lost answer is asked for again, and the taps in it count once', async () => {
  const c = open();
  await taps(c, 4);
  server.after = network;
  await pass(3000);
  await taps(c, 2);
  assert.equal(c.shown, 6);
  assert.equal(c.online, false);
  server.after = () => {};
  await pass(30_000);
  assert.deepEqual([server.total, c.shown, c.online], [6, 6, true]);
});

test('what the server does not take yet goes again, and the number never drops meanwhile', async () => {
  const c = open();
  server.most = 5;
  await taps(c, 12);
  for (let i = 0; i < 80; i++) {
    await pass(500);
    assert.equal(c.shown, 12);
    if (i === 12) assert.equal(server.bodies.length, 2, 'not before the server wants to hear of it');
  }
  assert.deepEqual([server.total, device.unsent], [12, 0]);
});

test('taps that could not be sent survive a reload, once', async () => {
  const a = open();
  await taps(a, 7);
  server.before = network;
  a.leave();
  await pass(500);
  close(a);
  await pass(60_000);
  server.before = () => {};
  const b = open();
  assert.equal(b.shown, 7);
  await pass(30_000);
  assert.deepEqual([server.total, b.shown, open().shown], [7, 7, 7]);
  // And the server hears how old they are.
  const [{ now, taps: [first] }] = server.bodies as [Body];
  assert.ok(now - first![0]! > 60_000);
});

test('what a tab that was killed had not reported, another one reports by itself', async () => {
  const [a, b] = [open(), open()];
  await pass(1000);
  await taps(a, 3);
  await pass(500);
  close(a);
  await pass(60_000);
  assert.deepEqual([server.total, b.shown], [3, 3]);
});

test('a page that opens does not clear away what another tab has only just written', async () => {
  const a = open();
  await taps(a, 1);
  await pass(8000);
  device.lag = 40;
  a.tap(1, 1, 0);
  await pass(310);
  assert.equal(device.unsent, 0, 'it is still on its way to the device');
  const b = open();
  await pass(100);
  close(a);
  await pass(60_000);
  assert.deepEqual([server.total, b.shown], [2, 2]);
});

test('what a tab writes down while another one reports its older taps for it stays there', async () => {
  const a = open();
  await taps(a, 1);
  await pass(8000);
  server.before = network;
  await taps(a, 3);
  await pass(11_000);
  server.before = () => {};
  device.lag = 150;
  a.tap(1, 1, 0);
  await pass(310);
  const b = open();
  await pass(100);
  assert.equal(server.total, 4);
  close(a);
  await pass(60_000);
  assert.deepEqual([server.total, b.shown], [5, 5]);
});

test('two tabs tapped in turn show the same number, and it never drops, however late and in whatever order the answers come', async () => {
  const both = [open(), open()] as const;
  await pass(2000);
  let made = 0;
  server.after = () => new Promise((done) => clock.set(done as () => void, 100 + (made * 7919) % 12_000));
  for (let i = 0; i < 120; i++) {
    both[Math.floor(i / 7) % 2]!.tap(i, i, 0);
    made++;
    await pass(400);
    assert.deepEqual(both.map((c) => c.shown), [made, made]);
  }
});

test('on a slow connection a page waits for one answer before it asks again', async () => {
  const c = open();
  await settle();
  const answer = door('/tap');
  server.after = answer.wait;
  for (let i = 0; i < 20; i++) {
    await taps(c, 1, 1000);
    if (i === 12) c.leave();
  }
  assert.equal(server.asked, 1);
  answer.open();
  await pass(20_000);
  assert.deepEqual([server.total, c.shown], [20, 20]);
});

test('a report the server cannot read does not stand in the way of the next', async () => {
  const c = open();
  server.refuse = { status: 400, retry: 0 };
  await taps(c, 3);
  await pass(3000);
  // They count for nothing, here either, and are not kept.
  assert.deepEqual([c.shown, device.unsent, server.asked], [0, 0, 1]);
  server.refuse = null;
  await taps(c, 2);
  await pass(8000);
  assert.deepEqual([server.total, c.shown, device.unsent], [2, 2, 0]);
});

test('taps made just before a reload are there at once, and count once', async () => {
  const a = open();
  await taps(a, 5);
  await pass(4000);
  await taps(a, 3);
  a.leave();
  const b = open();
  assert.equal(b.shown, 8);
  await taps(b, 2);
  // The first page may come back from the browser's memory and go on.
  await taps(a, 1);
  await pass(60_000);
  assert.deepEqual([server.total, b.shown, a.shown], [11, 11, 11]);
});

test('taps too old for the server to remember are not reported again', async () => {
  const a = open();
  await pass(2000);
  await taps(a, 3);
  server.after = network;
  a.leave();
  await settle();
  close(a);
  server.after = () => {};
  clock.now += 25 * HOUR;
  const b = open();
  await pass(30_000);
  await taps(b, 1);
  await pass(30_000);
  assert.deepEqual(server.bodies.map((body) => body.taps.length), [3, 1]);
  assert.deepEqual([server.total, b.shown], [4, 4]);
});

test('nor is the number ever too high after a reload, when nobody was left to hear that they had arrived', async () => {
  const a = open();
  await taps(a, 5);
  await pass(8000);
  await taps(a, 3);
  a.leave();
  close(a);
  const b = open();
  await taps(b, 2);
  for (let i = 0; i < 40; i++) {
    await pass(500);
    assert.equal(b.shown, 10);
  }
  assert.equal(server.total, 10);
});

test('however often somebody reloads, or leaves and comes back, nothing is counted twice, and nothing piles up', async () => {
  let c = open();
  // The server hears of these, but nobody hears its answer.
  server.after = network;
  await taps(c, 3);
  await pass(3000);
  server.after = () => {};
  for (let i = 0; i < 60; i++) {
    c.leave();
    if (i % 2) {
      close(c);
      c = open();
    } else c.heard(400);
    await taps(c, 1);
    await pass(i % 3 ? 7000 : 100);
    assert.equal(c.shown, 4 + i);
  }
  await pass(20_000);
  assert.deepEqual([server.total, c.shown], [63, 63]);
  assert.ok(device.map.size <= 3, `${device.map.size} things on the device`);
});

test('a page that only looks in hands on the count', async () => {
  const a = open();
  await taps(a, 5);
  await pass(8000);
  a.leave();
  close(a);
  await pass(2 * HOUR);
  close(open());
  assert.equal(open().shown, 5);
});

for (const [what, wakes] of [
  ['with another tab open', async (a: Count) => {
    await taps(open(), 1);
    await pass(10_000);
    wake(a);
  }],
  ['and tapped at once', async (a: Count) => {
    wake(a);
    await taps(a, 1);
  }],
  ['with a clock that stood still, as on a phone', async (a: Count) => {
    await taps(open(), 1);
    await pass(10_000);
    wake(a);
  }],
  ['with a clock that stood still, and tapped at once', async (a: Count) => {
    wake(a);
    await taps(a, 1);
  }],
] as [string, (a: Count) => Promise<void>][])
  test(`a page that wakes after a day does not report again what may have been counted, ${what}`, async () => {
    const still = what.includes('clock');
    const slept = 26 * HOUR;
    const a = open();
    await taps(a, 3);
    await pass(5000);
    await taps(a, 2);
    await pass(500);
    server.after = network;
    sleep(a);
    await settle();
    server.after = () => {};
    // The page's own clock may stop while the device sleeps; the device's does not.
    if (still) jump = slept;
    else clock.now += slept;
    for (const person of server.people.values()) for (const run of person.runs.values()) run.seen -= still ? slept : 0;
    await wakes(a);
    await pass(30_000);
    assert.deepEqual([server.people.size, server.total, a.shown, device.unsent], [1, 6, 6, 0]);
  });

test('nor does one whose device slept for a day without telling it', async () => {
  const a = open();
  await taps(a, 3);
  await pass(8000);
  server.after = network;
  await taps(a, 2);
  await pass(7000);
  server.after = () => {};
  assert.equal(server.total, 5);
  clock.now += 26 * HOUR;
  await pass(30_000);
  await taps(a, 1);
  await pass(8000);
  assert.deepEqual([server.total, a.shown], [6, 6]);
});

test("setting the device's clock changes nothing", async () => {
  const c = open();
  await taps(c, 3);
  jump = HOUR;
  for (const next of [48 * HOUR, -48 * HOUR, 0]) {
    await taps(c, 3);
    await pass(8000);
    jump = next;
  }
  await taps(c, 3);
  await pass(8000);
  assert.equal(server.total, 15);
  const times = server.bodies.flatMap((b) => b.taps.map((t) => t[0]!));
  assert.deepEqual(times, times.toSorted((a, b) => a - b));
  assert.ok(times.at(-1)! < 60_000 && server.bodies.every((b) => b.taps.at(-1)![0]! <= b.now));
});

test('a page that wakes with an old view of the device leaves the fresh taps of others alone', async () => {
  const [a, b] = [open(), open()];
  await taps(a, 1);
  await pass(8000);
  server.before = network;
  await taps(a, 3);
  await pass(1000);
  sleep(b);
  await settle();
  clock.now += 26 * HOUR;
  await taps(a, 2);
  await pass(1000);
  wake(b);
  close(a);
  server.before = () => {};
  await pass(30_000);
  assert.deepEqual([server.total, b.shown], [3, 3]);
});

test('two naps, each shorter than a day, do not make old taps young', async () => {
  // Two taps are counted, but the answer that says so is lost. The page's own clock stands still while the phone sleeps.
  const a = open();
  await taps(a, 3);
  await pass(8000);
  server.after = network;
  await taps(a, 2);
  await pass(7000);
  server.before = network;
  for (let i = 0; i < 2; i++) {
    a.leave();
    await pass(1000);
    jump += 13 * HOUR;
    for (const person of server.people.values()) for (const run of person.runs.values()) run.seen -= 13 * HOUR;
    a.heard(400);
    await taps(a, 1);
    // (The two are too old by the second time. That they were counted is heard later.)
    assert.equal(a.shown, i ? 5 : 6);
    await pass(1000);
  }
  server.before = server.after = () => {};
  await taps(open(), 1);
  await pass(60_000);
  assert.deepEqual([server.total, a.shown, device.unsent], [8, 8, 0]);
});

for (const status of [429, 500, 503])
  test(`a server that asks for a pause (${status}) gets it, whatever happens on the page`, async () => {
    const c = open();
    await settle();
    server.refuse = { status, retry: 40 };
    await taps(c, 1);
    await pass(3000);
    assert.equal(server.asked, 1);
    for (let i = 0; i < 34; i++) {
      await taps(c, 1, 0);
      if (i === 10) c.leave();
      if (i === 20) assert.equal(await c.name('Ada'), 'offline');
      if (i === 25) assert.equal(await c.board(), null);
      if (i === 30) assert.equal(await forget(c), false);
      await pass(1000);
    }
    assert.deepEqual([server.asked, c.shown, c.online], [1, 35, status < 500]);
    server.refuse = null;
    await pass(30_000);
    assert.equal(server.total, 35);
  });

test('a pause lasts as long as the server asks', async () => {
  const c = open();
  await settle();
  server.refuse = { status: 503, retry: 7200 };
  await taps(c, 1);
  await pass(3000);
  server.refuse = null;
  await pass(7195_000);
  assert.equal(server.asked, 1);
  await pass(120_000);
  assert.deepEqual([server.asked, server.total], [2, 1]);
});

test('nor does a shorter one, asked for by an answer that was still on its way, cut it', async () => {
  const c = open();
  await pass(2000);
  const board = door('/board');
  server.before = board.wait;
  const answer = c.board();
  server.refuse = { status: 429, retry: 7200 };
  await taps(c, 1);
  await pass(3000);
  assert.equal(server.asked, 1);
  server.refuse = { status: 503, retry: 10 };
  board.open();
  assert.equal(await answer, null);
  await pass(60_000);
  c.leave();
  await pass(7000_000);
  assert.equal(server.asked, 2);
});

test('a name that is refused for now stops no taps', async () => {
  const c = open();
  await taps(c, 1);
  await pass(8000);
  const { fetch } = server;
  server.fetch = async (url, init) => (url.endsWith('/name') ? Response.json({ error: 'later' }, { status: 429 }) : fetch(url, init));
  assert.equal(await c.name('Ada'), 'later');
  await taps(c, 1);
  await pass(8000);
  assert.equal(server.total, 2);
});

test('while the server makes up its mind the number stands, and then the server is right', async () => {
  const c = open();
  await taps(c, 20);
  await pass(8000);
  server.say = 'follow';
  server.counts = false;
  await taps(c, 10);
  await pass(8000);
  assert.equal(c.me.count, 20);
  assert.equal(c.shown, 30);
  server.say = undefined;
  await taps(c, 1);
  assert.equal(c.shown, 31);
  await pass(8000);
  assert.equal(c.shown, 20);
});

test('while the trout rests its taps move nothing', async () => {
  const c = open();
  await taps(c, 5);
  await pass(8000);
  server.say = 'rest';
  server.counts = false;
  await taps(c, 1);
  await pass(8000);
  assert.equal(c.shown, 5);
  await taps(c, 4);
  assert.equal(c.shown, 5);
  server.say = undefined;
  server.counts = true;
  await pass(8000);
  await taps(c, 1);
  assert.equal(c.shown, 10);
});

test('a long wait is sent in parts the server accepts', async () => {
  const c = open();
  for (let i = 0; i < 1500; i++) c.tap(1, 1, 0);
  await pass(20_000);
  assert.equal(server.total, 1500);
  assert.ok(server.bodies.every((b) => b.taps.length <= 600));
});

test('no more is kept than can count in a day, and writing it down does not get in the way of tapping', async () => {
  const c = open();
  await pass(2000);
  server.before = network;
  device.writes = 0;
  await taps(c, 100, 20);
  assert.ok(device.writes <= 7, `${device.writes} times in two seconds`);
  for (let i = 0; i < 20_000; i++) c.tap(1, 1, 0);
  assert.equal(c.waiting, 20_000);
  await pass(20_000);
  device.writes = 0;
  await taps(c, 100, 20);
  assert.ok(device.writes <= 1, `${device.writes} times in two seconds`);
});

// ---- One browser, one person ------------------------------------------------------------------------------------------

test('two tabs opened together are one person', async () => {
  const [a, b] = [open(), open()];
  await taps(a, 2, 0);
  await taps(b, 3, 0);
  await pass(20_000);
  assert.equal(server.people.size, 1);
  assert.deepEqual([server.total, a.shown, b.shown, open().shown], [5, 5, 5, 5]);
});

for (const lag of [30, 150, 400])
  for (const wait of [0, 110])
    test(`and also when each sees ${lag} ms late what the other does, taps after ${wait} ms and leaves at once`, async () => {
      device.lag = lag;
      const [a, b] = [open(), open()];
      await pass(wait);
      await taps(a, 2, 0);
      await taps(b, 3, 0);
      await pass(300);
      a.leave();
      b.leave();
      await pass(20_000);
      assert.equal(server.people.size, 1);
      assert.deepEqual([server.total, a.shown, b.shown, open().shown], [5, 5, 5, 5]);
    });

test('a tab that finds out late who it is joins whom the device knows by then', async () => {
  const cookie = door('/api/me');
  server.after = cookie.wait;
  const a = open();
  await taps(a, 1);
  server.after = () => {};
  server.before = (path) => path === '/tap' && network(); // so the server has said nothing yet of either
  const b = open();
  await taps(b, 2);
  cookie.open();
  await taps(b, 1);
  server.before = () => {};
  await pass(20_000);
  assert.deepEqual([server.people.size, server.total, a.shown, b.shown], [1, 4, 4, 4]);
});

for (const [what, lag, meanwhile] of [
  ['of a tab that has closed since', 0, (b: Count) => close(b)],
  ['this tab has not seen yet', 50, () => {}],
  ['this tab has not seen yet, of one that has closed since', 50, (b: Count) => close(b)],
] as [string, number, (b: Count) => void][])
  test(`an answer that comes late does not replace later news ${what}`, async () => {
    const [a, b] = [open(), open()];
    await taps(a, 1);
    await pass(8000);
    assert.equal(await a.name('Ada'), null);
    await taps(a, 4);
    const answer = door('/tap');
    server.after = answer.wait;
    await pass(7000);
    server.after = () => {};
    assert.equal(server.total, 5);
    await taps(b, 3);
    device.lag = lag;
    assert.equal(await b.name('Bea'), null);
    meanwhile(b);
    await settle();
    answer.open();
    await settle();
    if (!lag) assert.deepEqual([a.shown, a.me.name], [8, 'Bea']);
    await pass(1000);
    const c = open();
    assert.deepEqual([server.total, a.shown, c.shown, a.me.name, c.me.name], [8, 8, 8, 'Bea', 'Bea']);
  });

test('a second tab takes nothing from a page that is still being tapped', async () => {
  const a = open();
  await taps(a, 1);
  await pass(4000);
  server.before = network;
  await taps(a, 1);
  await pass(22_000);
  const b = open();
  await pass(400);
  server.before = () => {};
  await taps(a, 1);
  assert.equal(a.shown, 3);
  await pass(60_000);
  assert.deepEqual([server.total, a.shown, b.shown], [3, 3, 3]);
});

test('a name given in one tab is known in the others, and stays', async () => {
  const [a, b] = [open(), open()];
  await taps(a, 2);
  await pass(10_000);
  assert.equal(await a.name('Ada'), null);
  await taps(b, 2);
  await pass(10_000);
  assert.deepEqual([a.me.name, b.me.name, open().me.name], ['Ada', 'Ada', 'Ada']);
});

test('an answer about a name also says what has been counted meanwhile', async () => {
  const [a, b] = [open(), open()];
  await taps(a, 1);
  await pass(8000);
  const answer = door('/tap');
  server.after = answer.wait;
  await taps(b, 2);
  await pass(7000);
  server.after = () => {};
  assert.equal(await a.name('Ada'), null);
  assert.deepEqual([server.total, a.shown], [3, 3]);
  await settle();
  assert.equal(b.shown, 3);
  answer.open();
  await pass(8000);
  assert.deepEqual([a.shown, b.shown, b.me.name], [3, 3, 'Ada']);
});

test('a browser that forgot the page still has its count', async () => {
  const a = open();
  await taps(a, 5);
  await pass(4000);
  await a.name('Ada');
  close(a);
  device.map.clear();
  const b = open();
  // Tapping before the answer must not make a second person.
  await taps(b, 2);
  await pass(8000);
  assert.deepEqual([server.people.size, b.me.name, b.shown], [1, 'Ada', 7]);
});

test('it is there without a tap, also in the next page, and when the browser forgets while the page is open', async () => {
  const a = open();
  await taps(a, 5);
  await pass(4000);
  await a.name('Ada');
  const has = (c: Count) => assert.deepEqual([c.shown, c.me.name], [5, 'Ada']);
  for (let i = 0; i < 2; i++) {
    device.map.clear();
    const b = open();
    await pass(200);
    has(b);
    close(b);
    const c = open();
    has(c);
    close(c);
  }
  device.map.clear();
  tabOf(a).copy.clear();
  a.heard(400);
  assert.equal(a.shown, 0);
  await pass(500);
  has(a);
  // The cookie has had its copy, and nothing of all this gives it another.
  await taps(a, 1);
  await pass(8000);
  await taps(open(), 1);
  await pass(8000);
  assert.equal(server.copies.length, 1);
});

test('whatever is found on the device, the page opens and counts', async () => {
  device.map.set('trout', 'rubbish').set('trout-a', '{').set('trout-b', '3');
  const c = open();
  await taps(c, 2);
  await pass(8000);
  assert.deepEqual([server.total, c.shown, device.map.size, device.cookie], [2, 2, 2, device.key]);
  assert.notEqual(device.key, 'rubbish');
});

const cut = () => new Response('{"key": "ke');
const broken = () => Response.json({ error: 'oh' }, { status: 500 });
for (const [what, at, fault] of [
  ['one bad moment of the connection', '/api/me', network],
  ['a cookie whose answer is cut short', '/api/me', cut],
  ['a cookie that is broken for a moment', '/api/me', broken],
  ['a server that does not answer at first', '/me', network],
  ['a server whose answer is cut short', '/me', cut],
  ['a server that is broken for a moment', '/me', broken],
] as [string, string, () => Response][])
  test(`${what} makes nobody a second person`, async () => {
    const a = open();
    await taps(a, 4);
    await pass(4000);
    close(a);
    device.map.clear();
    let bad = 0;
    const { fetch } = server;
    globalThis.fetch = (async (url: string, init: never) => (url.replace('https://count', '') === at && !bad++ ? fault() : fetch(url, init))) as never;
    const b = open();
    await settle();
    assert.deepEqual([bad, b.shown], [1, 0]);
    // Found out without a tap.
    await pass(20_000);
    assert.equal(b.shown, 4);
    await taps(b, 1);
    await pass(8000);
    assert.deepEqual([server.people.size, server.total, b.shown], [1, 5, 5]);
  });

test('leaving before the cookie has answered makes nobody a second person', async () => {
  const a = open();
  await taps(a, 4);
  await pass(4000);
  close(a);
  device.map.clear();
  const cookie = door('/api/me');
  server.before = cookie.wait;
  const b = open();
  await taps(b, 2);
  b.leave();
  await settle();
  close(b);
  server.before = () => {};
  const c = open();
  await pass(8000);
  assert.deepEqual([server.people.size, c.shown], [1, 6]);
});

test('a cookie that stays broken does not keep anybody from playing', async () => {
  const { fetch } = server;
  let asked = 0;
  globalThis.fetch = (async (url: string, init: never) => (url === '/api/me' ? (asked++, broken()) : fetch(url, init))) as never;
  const c = open();
  await taps(c, 3);
  await pass(60_000);
  assert.deepEqual([server.total, c.shown], [3, 3]);
  // Nor is it asked for ever.
  await taps(c, 300);
  assert.equal(asked, 4);
});

test('a copy that failed is made again', async () => {
  const c = open();
  await settle();
  server.before = (path) => path === '/api/me' && network();
  await taps(c, 2);
  await pass(4000);
  assert.equal(device.cookie, null);
  server.before = () => {};
  await taps(c, 2);
  await pass(8000);
  assert.equal(device.cookie, device.key);
});

test('a copy that means nothing to the server is a stranger', async () => {
  device.cookie = 'old';
  const c = open();
  await taps(c, 2);
  await pass(4000);
  assert.deepEqual([server.total, c.shown, device.cookie], [2, 2, device.key]);
  assert.notEqual(device.key, 'old');
});

test('somebody the server no longer knows starts over, and loses nothing tapped since in any tab', async () => {
  const [a, b] = [open(), open()];
  await taps(a, 5);
  await pass(10_000);
  server.people.clear();
  await taps(a, 2);
  await taps(b, 4);
  await pass(30_000);
  assert.deepEqual([server.people.size, server.total, a.shown, b.shown, device.cookie], [1, 6, 6, 6, device.key]);
});

test('whoever clears the browser starts from zero, also in a page that is open', async () => {
  const c = open();
  await taps(c, 3);
  await pass(8000);
  device.map.clear();
  tabOf(c).copy.clear();
  device.cookie = null;
  c.heard();
  await taps(c, 2);
  await pass(8000);
  assert.deepEqual([c.shown, c.me.count, server.people.size], [2, 2, 2]);
});

// ---- Forgetting -------------------------------------------------------------------------------------------------------

/** Nobody on the server, nothing in the cookie, and on the device only the key of somebody who has not done anything yet. */
const nothing = () => [server.people.size, [...device.map.keys()], device.cookie];
const NOTHING = [0, ['trout'], null];

test('forgetting leaves nothing, and whoever taps on is somebody new', async () => {
  const [c, killed] = [open(), open()];
  await taps(c, 5);
  await pass(4000);
  const { key } = device;
  await taps(killed, 4);
  close(killed);
  await taps(c, 2);
  let seen = c.shown;
  c.onChange = () => (seen = c.shown);
  assert.ok(seen > 7);
  assert.equal(await forget(c), true);
  assert.deepEqual([seen, ...nothing()], [0, ...NOTHING]);
  await pass(20_000);
  assert.deepEqual([c.shown, ...nothing()], [0, ...NOTHING]);
  await taps(c, 1);
  await pass(4000);
  assert.deepEqual([server.total, c.shown], [1, 1]);
  assert.notEqual(device.key, key);
});

for (const say of ['follow', 'rest'])
  test(`whatever the server thought of somebody forgotten (${say}), whoever comes next starts afresh`, async () => {
    const c = open();
    await taps(c, 5);
    await pass(8000);
    server.say = say;
    server.counts = false;
    await taps(c, 5);
    await pass(8000);
    server.counts = true;
    server.say = undefined;
    assert.equal(await forget(c), true);
    assert.equal(c.shown, 0);
    await taps(c, 2);
    assert.equal(c.shown, 2);
    await pass(8000);
    // And is remembered by the cookie like anybody.
    assert.deepEqual([server.total, c.shown, device.cookie], [2, 2, device.key]);
  });

test('forgetting while the first answer is on its way still forgets', async () => {
  const c = open();
  await settle();
  await taps(c, 3);
  const answer = door('/tap');
  server.after = answer.wait;
  await pass(3000);
  assert.equal(server.total, 3);
  const done = c.forget();
  await pass(1000);
  answer.open();
  await pass(300);
  assert.equal(await done, true);
  await pass(20_000);
  assert.deepEqual([c.shown, ...nothing()], [0, ...NOTHING]);
});

for (const failed of [false, true])
  test(`forgetting ${failed ? 'after the cookie could not be reached' : 'while the cookie is still being asked'} deletes whom it names`, async () => {
    const a = open();
    await taps(a, 4);
    await pass(4000);
    close(a);
    device.map.clear();
    const cookie = door('/api/me');
    server.before = failed ? network : cookie.wait;
    const b = open();
    await settle();
    if (failed) server.before = () => {};
    const done = b.forget();
    await pass(1000);
    cookie.open();
    await pass(1000);
    assert.equal(await done, true);
    await pass(20_000);
    assert.deepEqual([b.shown, ...nothing()], [0, ...NOTHING]);
  });

test('forgetting works before any answer has come', async () => {
  const c = open();
  await pass(2000);
  await taps(c, 4);
  server.after = (path) => path === '/tap' && network();
  await pass(3000);
  assert.deepEqual([server.total, c.me.count], [4, 0]);
  await pass(10_000);
  server.after = () => {};
  assert.equal(await forget(c), true);
  await pass(20_000);
  assert.deepEqual([c.shown, ...nothing()], [0, ...NOTHING]);
});

for (const fault of [network, broken])
  test(`forgetting that does not work (${fault.name}) says so, and changes nothing`, async () => {
    const c = open();
    await taps(c, 4);
    await pass(4000);
    const { fetch } = server;
    server.fetch = async (url, init) => (url.endsWith('/forget') ? fault() : fetch(url, init));
    assert.equal(await forget(c), false);
    server.fetch = fetch;
    assert.deepEqual([c.shown, open().shown, server.total], [4, 4, 4]);
    await settle();
    assert.equal(device.cookie, device.key);
  });

test('whoever was forgotten, though the answer to that was lost, is somebody new from the next report on', async () => {
  const c = open();
  await taps(c, 3);
  await pass(8000);
  assert.equal(await c.name('Ada'), null);
  server.after = (path) => path === '/forget' && network();
  assert.equal(await forget(c), false);
  server.after = () => {};
  await taps(c, 1);
  await pass(8000);
  assert.deepEqual([c.shown, c.me.name, [...device.map.keys()]], [0, null, ['trout']]);
  await taps(c, 2);
  await pass(8000);
  assert.deepEqual([server.people.size, server.total, c.shown], [1, 2, 2]);
});

test('forgetting in one tab is forgetting in all of them', async () => {
  const [a, b] = [open(), open()];
  await taps(a, 5);
  await pass(10_000);
  await taps(b, 2);
  const answer = door('/tap');
  server.after = answer.wait;
  await pass(7000);
  const done = a.forget();
  await settle();
  answer.open();
  await pass(300);
  assert.equal(await done, true);
  await pass(20_000);
  assert.deepEqual([a.shown, b.shown, ...nothing()], [0, 0, ...NOTHING]);
});

test('forgetting before the first taps of another tab have reached the server', async () => {
  const [a, b] = [open(), open()];
  await pass(1000);
  await taps(a, 3);
  const upload = door('/tap');
  server.before = upload.wait;
  await pass(3000);
  assert.equal(await forget(b), true);
  upload.open();
  await pass(20_000);
  assert.deepEqual([a.shown, b.shown, ...nothing()], [0, 0, ...NOTHING]);
});

test('a tab that hears first that somebody has been forgotten keeps none of their taps, and forgetting has worked', async () => {
  const [a, b] = [open(), open()];
  await pass(2000);
  await taps(a, 3);
  const upload = door('/tap');
  server.before = upload.wait;
  await pass(3000);
  server.before = () => {};
  const answer = door('/forget');
  server.after = answer.wait;
  const done = b.forget();
  await settle();
  upload.open();
  await pass(1000);
  assert.equal(a.shown, 0);
  await taps(a, 1);
  answer.open();
  await pass(300);
  assert.equal(await done, true);
  await pass(20_000);
  // Only what was tapped since.
  assert.deepEqual([server.people.size, server.total, a.shown, b.shown], [1, 1, 1, 1]);
});

test('a page that finds out who it is while another one has them forgotten knows nothing of them', async () => {
  const a = open();
  await taps(a, 4);
  await pass(4000);
  await a.name('Ada');
  close(a);
  device.map.clear();
  const answer = door('/me');
  server.after = answer.wait;
  const b = open();
  await settle();
  server.after = () => {};
  const c = open();
  assert.equal(await forget(c), true);
  answer.open();
  await pass(1000);
  assert.deepEqual([b.shown, b.me.name], [0, null]);
});

test('a page that closes in the moment another one forgets hands on neither its taps nor its news', async () => {
  const [a, b] = [open(), open()];
  await taps(a, 1);
  await pass(8000);
  assert.equal(await a.name('Ada'), null);
  await taps(a, 4);
  const answer = door('/tap');
  server.after = answer.wait;
  await pass(7000);
  server.after = () => {};
  await taps(a, 2, 0);
  device.lag = 40;
  assert.equal(await forget(b), true);
  close(b);
  await pass(10);
  answer.open();
  await settle();
  a.leave();
  close(a);
  await pass(1000);
  const c = open();
  assert.deepEqual([c.shown, c.me.name], [0, null]);
  await pass(20_000);
  assert.deepEqual([c.shown, server.total, device.unsent], [0, 0, 0]);
});

test('what the server then refuses is not held against whoever comes next', async () => {
  const [a, b] = [open(), open()];
  await pass(1000);
  await taps(a, 3);
  const upload = door('/tap');
  server.before = upload.wait;
  await pass(3000);
  server.before = () => {};
  assert.equal(await forget(b), true);
  await taps(b, 2);
  upload.open();
  await pass(20_000);
  await taps(a, 1);
  await pass(20_000);
  assert.deepEqual([server.people.size, server.total, a.shown, b.shown], [1, 3, 3, 3]);
});

test('whoever comes after a forgotten one gets none of their taps, also not from a page that was asleep', async () => {
  const [a, b] = [open(), open()];
  await taps(a, 3);
  await pass(8000);
  await taps(a, 2);
  server.after = network;
  sleep(a);
  await settle();
  server.after = () => {};
  assert.equal(await forget(b), true);
  await taps(b, 1);
  await pass(10_000);
  wake(a);
  await pass(30_000);
  assert.deepEqual([server.people.size, server.total, a.shown, b.shown, open().shown], [1, 1, 1, 1, 1]);
  await taps(a, 1);
  await pass(30_000);
  assert.deepEqual([server.total, a.shown, b.shown], [2, 2, 2]);
});

test('a page that wakes looks who it is before it says anything', async () => {
  const [a, b] = [open(), open()];
  device.seesAsleep = true;
  await taps(a, 3);
  await pass(8000);
  await taps(a, 2);
  // Nobody has told it to leave, and the first thing it does on waking is what it had planned.
  tabOf(a).asleep = true;
  assert.equal(await forget(b), true);
  await taps(b, 1);
  await pass(8000);
  const { key } = device;
  const { asked } = server;
  tabOf(a).asleep = false;
  tabOf(a).late.unshift(tabOf(a).late.splice(tabOf(a).late.findIndex((work) => `${work}`.includes('report')), 1)[0]!);
  catchUp(tabOf(a));
  await pass(30_000);
  assert.deepEqual([server.asked, device.key, device.cookie], [asked, key, key]);
  assert.deepEqual([server.people.size, server.total, a.shown, b.shown], [1, 1, 1, 1]);
});

for (const [when, ms] of [
  ['asked who it is', 0],
  ['was about to say who it is', 50],
  ['said who it is', 100],
] as const)
  test(`a page that slept since it ${when} is whoever another one has made meanwhile`, async () => {
    device.lag = 150;
    const a = open();
    if (ms) await pass(ms);
    sleep(a);
    const b = open();
    await pass(2000);
    await taps(b, 5);
    await pass(8000);
    wake(a);
    await pass(8000);
    await taps(a, 1);
    await pass(8000);
    assert.deepEqual([server.people.size, server.total, a.shown, b.shown], [1, 6, 6, 6]);
  });

test('a page that hears on waking first that somebody was forgotten, and then who has come since, is the latter', async () => {
  const [a, b] = [open(), open()];
  await taps(a, 3);
  await pass(8000);
  await taps(a, 2);
  const upload = door('/tap');
  server.before = upload.wait;
  sleep(a);
  await settle();
  const answer = door('/forget');
  server.after = answer.wait;
  const done = b.forget();
  await settle();
  upload.open();
  await settle();
  answer.open();
  await pass(1000);
  assert.equal(await done, true);
  await taps(b, 4);
  await pass(8000);
  wake(a);
  await pass(8000);
  assert.deepEqual([server.people.size, server.total, a.shown, b.shown], [1, 4, 4, 4]);
});

for (const late of ['/tap', '/name'])
  test(`an answer to ${late} that comes after forgetting changes nothing for whoever comes next`, async () => {
    const [a, b] = [open(), open()];
    await taps(a, 3);
    await pass(8000);
    const answer = door(late);
    server.after = answer.wait;
    await taps(a, 2);
    if (late === '/name') void a.name('Ada');
    await pass(7000);
    server.after = () => {};
    assert.equal(await forget(b), true);
    await taps(b, 1);
    device.lag = 50;
    answer.open();
    await settle();
    assert.deepEqual([a.shown, a.me.name], [0, null]);
    await pass(30_000);
    const c = open();
    assert.deepEqual([server.people.size, server.total, a.shown, b.shown, c.shown, c.me.name], [1, 1, 1, 1, 1, null]);
  });

test('a copy of the key that arrives after forgetting does not stay', async () => {
  const [a, b] = [open(), open()];
  await pass(1000);
  const copy = door('/api/me');
  server.before = (path) => path === '/tap' || ((server.before = () => {}), copy.wait(path));
  await taps(a, 3);
  await pass(4000);
  assert.equal(await forget(b), true);
  await settle();
  copy.open();
  await pass(20_000);
  assert.deepEqual([a.shown, b.shown, ...nothing()], [0, 0, ...NOTHING]);
});

test('a page that wakes hears first what happened, and makes none', async () => {
  const [a, b] = [open(), open()];
  // Its first answer comes, and with it the time for a copy, when it is asleep.
  await taps(a, 2);
  const upload = door('/tap');
  server.before = upload.wait;
  await pass(3000);
  sleep(a);
  upload.open();
  await settle();
  server.before = () => {};
  assert.equal(await forget(b), true);
  await taps(b, 1);
  await pass(8000);
  wake(a);
  await settle();
  close(a);
  await pass(20_000);
  assert.deepEqual([server.people.size, server.total, server.copies], [1, 1, [null, device.key]]);
});

// ---- Everything at once -----------------------------------------------------------------------------------------------

test('whatever the connection, the tabs, the reloads and the naps do, every tap counts once for one person', async () => {
  const [from, to] = (process.env.STORMS ?? '1-40').split('-').map(Number) as [number, number];
  for (let storm = from; storm <= to; storm++) {
    begin();
    let a = storm * 0x9e3779b9;
    const random = () => {
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), a | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
    const pick = <T>(from: T[]) => from[Math.floor(random() * from.length)]!;
    device.lag = pick([0, 0, 5, 40, 150, 400]);
    device.seesAsleep = random() < 0.5;
    const tabs = Array.from({ length: pick([1, 1, 2, 3]) }, open);
    const awake = () => tabs.filter((c) => !tabOf(c).asleep);
    const weather = [() => {}, () => {}, network, () => random() < 0.5 && network(), () => new Promise((done) => page.run(undefined, () => setTimeout(done, random() * 9000)))];
    // What has been tapped since the last time somebody was forgotten; `sure`: without what may have grown too old.
    let made = 0;
    let sure = 0;
    const story: string[] = [];
    // What each tab showed last.
    const shown = new Map<Count, number>();
    const calm = () => {
      server.before = server.after = () => {};
      server.refuse = null;
      server.most = Infinity;
    };
    for (let step = 0; step < 60; step++) {
      const what = random();
      if (!awake().length) tabs.push(open());
      if (what < 0.02) {
        // One more visit, and a week later Safari has thrown away what the page had stored.
        calm();
        tabs.forEach((c) => tabOf(c).asleep && wake(c));
        await pass(60_000);
        tabs.push(open());
        await pass(1000);
        tabs.splice(0).forEach(close);
        assert.equal(device.unsent, 0);
        device.map.clear();
        // Somebody the server never managed to answer is lost with the device.
        if (!device.cookie) {
          server.people.clear();
          made = sure = 0;
        }
        tabs.push(open());
        story.push('wiped');
      } else if (what < 0.04) {
        const c = pick(awake());
        const { before, after, refuse } = server;
        server.refuse = null;
        server.before = (path) => !/forget|me$/.test(path) && before(path);
        server.after = (path) => !/forget|me$/.test(path) && after(path);
        // A page that has not found out yet who it is cannot know whose taps it has.
        const unowned = tabs.reduce((n, other) => n + (knows(other) ? 0 : other.waiting), 0);
        let done = false;
        for (let i = 0; i < 9 && !done; i++) {
          void c.forget().then((d) => (done = d));
          await pass(35_000);
        }
        assert.ok(done, `storm ${storm}: could not forget`);
        Object.assign(server, { before, after, refuse });
        made = unowned;
        sure = 0;
        story.push('forgotten');
      } else if (what < 0.05) {
        // A day later. What was still unsent may be too old now.
        for (const c of awake()) sleep(c);
        await pass(20_000);
        const { unsent } = device;
        if (random() < 0.5) clock.now += 26 * HOUR;
        else {
          jump += 26 * HOUR;
          for (const person of server.people.values()) for (const run of person.runs.values()) run.seen -= 26 * HOUR;
        }
        sure -= Math.min(sure, unsent);
        wake(pick(tabs));
        story.push(`a day, with ${unsent} unsent`);
      } else if (what < 0.09) {
        pick(awake()).leave();
        story.push('hidden');
      } else if (what < 0.13) {
        sleep(pick(awake()));
        story.push('asleep');
      } else if (what < 0.17) {
        const c = pick(tabs);
        if (tabOf(c).asleep) wake(c);
        story.push('awake');
      } else if (what < 0.45) {
        const n = 1 + Math.floor(random() * 6);
        await taps(pick(awake()), n, Math.floor(random() * 200));
        made += n;
        sure += n;
        story.push(`${n} taps`);
      } else if (what < 0.55) {
        server.before = pick(weather);
        server.after = pick(weather);
        server.refuse = random() < 0.15 ? { status: random() < 0.5 ? 503 : 429, retry: 20 } : null;
        server.most = random() < 0.2 ? 3 : Infinity;
        story.push('weather');
      } else if (what < 0.65 && tabs.length < 4) {
        tabs.push(open());
        story.push('open');
      } else if (what < 0.8 && tabs.length > 1) {
        // Closed with a goodbye, or killed once its taps were on the device.
        const c = pick(tabs);
        const goodbye = random() < 0.7;
        if (goodbye && !tabOf(c).asleep) c.leave();
        else await pass(500);
        close(c);
        tabs.splice(tabs.indexOf(c), 1);
        story.push(goodbye ? 'close' : 'kill');
      } else {
        const ms = Math.floor(random() * 15_000);
        await pass(ms);
        story.push(`${ms} ms`);
      }
      await pass(device.lag * 2);
      await settle();
      assert.ok(server.total <= made, `storm ${storm}: ${server.total} counted of ${made}: ${story.join(', ')}`);
      // At no moment does a tab show more than was tapped, or less than before.
      if (/^(wiped|forgotten|a day)/.test(story.at(-1)!)) shown.clear();
      for (const c of awake().filter(knows)) {
        assert.ok(c.shown <= made && c.shown >= (shown.get(c) ?? 0), `storm ${storm}: ${c.shown} after ${shown.get(c)}, of ${made}: ${story.join(', ')}`);
        shown.set(c, c.shown);
      }
    }
    calm();
    tabs.forEach((c) => tabOf(c).asleep && wake(c));
    await pass(180_000);
    // The next tap brings whatever a lost answer would have told.
    const last = open();
    await taps(last, 1);
    made++;
    sure++;
    await pass(20_000);
    const counted = server.total;
    const end = { people: server.people.size, counted: counted >= sure && counted <= made, everywhere: [last, ...tabs].every((c) => c.shown === counted), unsent: device.unsent, cookie: device.cookie === device.key };
    assert.deepEqual(end, { people: 1, counted: true, everywhere: true, unsent: 0, cookie: true }, `storm ${storm}: ${counted} counted of ${sure} to ${made}: ${story.join(', ')}`);
    for (const tab of device.tabs) close(tab.count);
    assert.deepEqual(device.broken, [], `storm ${storm}: ${story.join(', ')}`);
  }
});
