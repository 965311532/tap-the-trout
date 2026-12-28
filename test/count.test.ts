// The page's side of the count: nothing tapped is lost, nothing is counted twice, and one browser is one person.
import assert from 'node:assert/strict';
import { beforeEach, mock, test } from 'node:test';
import { Count } from '../src/count.ts';

type Body = { key: string | null; seed?: string; run: string; now: number; taps: number[][]; name: string };
type Person = { count: number; name: string | null; runs: Map<string, number> };
const real = { setImmediate };

/** What a browser keeps for the site. Every tab sees the same, and hears when another one changes it. */
class Device {
  map = new Map<string, string>();
  tabs = new Set<Tab>();
  cookie: string | null = null;
  view(tab: () => Tab) {
    const { map, tabs } = this;
    const tell = () => real.setImmediate(() => tabs.forEach((other) => other !== tab() && other.count.heard()));
    // A page that is gone writes nothing any more.
    return {
      get length() {
        return map.size;
      },
      key: (i: number) => [...map.keys()][i] ?? null,
      getItem: (k: string) => map.get(k) ?? null,
      setItem: (k: string, v: string) => void (tabs.has(tab()) && map.get(k) !== v && (map.set(k, v), tell())),
      removeItem: (k: string) => void (tabs.has(tab()) && map.delete(k) && tell()),
    };
  }
  get unsent() {
    return [...this.map.keys()].filter((k) => k.startsWith('trout-unsent-')).length;
  }
}
type Tab = { count: Count };

/** An honest server: one person per seed, every tap once. `before` and `after` say what the connection does. */
class Server {
  people = new Map<string, Person>();
  bodies: Body[] = [];
  asked = 0;
  before: (path: string) => unknown = () => {};
  after: (path: string) => unknown = () => {};
  refuse: { status: number; retry: number } | null = null;
  say: string | undefined;
  /** Taps it deals with at once. */
  most = Infinity;
  /** Taps it counts of those. */
  counts = true;

  fetch = async (url: string, init?: { body?: string }) => {
    const path = url.replace('https://count', '');
    await this.before(path);
    const answer = this.answer(path, init?.body === undefined ? null : JSON.parse(init.body));
    await this.after(path);
    return answer;
  };

  private answer(path: string, body: Body | null) {
    if (path === '/api/me') {
      if (!body) return Response.json({ key: device.cookie });
      device.cookie = body.key;
      return new Response(null, { status: 204 });
    }
    this.asked++;
    if (path === '/tap') this.bodies.push(body!);
    if (this.refuse) return Response.json({ retry: this.refuse.retry }, { status: this.refuse.status });
    const key = body!.key ?? `key of ${body!.seed}`;
    let person = this.people.get(key);
    if (path === '/forget') return this.people.delete(key), Response.json({});
    if (!person && body!.key) return Response.json({}, { status: 401 });
    if (!person) this.people.set(key, (person = { count: 0, name: null, runs: new Map() }));
    if (path === '/name') person.name = body!.name;
    const { count, name } = person;
    if (path !== '/tap') return Response.json({ count, rank: 3, name, ahead: null, every: 6000 });
    let upto = person.runs.get(body!.run) ?? -1;
    for (const [t] of body!.taps.filter(([t]) => t! > upto).slice(0, this.most)) {
      upto = t!;
      if (this.counts) person.count++;
    }
    person.runs.set(body!.run, upto);
    return Response.json({ ...(body!.key ? {} : { key }), upto, count: person.count, rank: 3, name, ahead: { name: 'Luca', count: 640 }, every: 6000, say: this.say });
  }

  get total() {
    return [...this.people.values()].reduce((n, p) => n + p.count, 0);
  }
}

let device: Device;
let server: Server;
let jump = 0;
/** Opens the page in a tab. */
const open = () => {
  const start = Date.now();
  const tab = {} as Tab;
  device.tabs.add(tab);
  tab.count = new Count('https://count', device.view(() => tab) as never, () => Date.now() + jump, () => Date.now() - start);
  return tab.count;
};
/** The page is gone: what it has sent is on its way, but it sends, hears and writes nothing more. */
const close = (c: Count) => {
  for (const tab of device.tabs) if (tab.count === c) device.tabs.delete(tab);
  const never = () => new Promise(() => {});
  Object.assign(c, { report: never, post: never, keepCopy: never });
};
const taps = (c: Count, n: number, gap = 100) => {
  for (let i = 0; i < n; i++) {
    c.tap(10 + i, 5, 0);
    mock.timers.tick(gap);
  }
};
const settle = async () => {
  for (let i = 0; i < 5; i++) await new Promise((done) => real.setImmediate(done));
};
const pass = async (ms: number, step = 250) => {
  for (let t = 0; t < ms; t += step) {
    mock.timers.tick(step);
    await settle();
  }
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

beforeEach(() => {
  mock.timers.reset();
  mock.timers.enable({ apis: ['setTimeout', 'Date'], now: 1_800_000_000_000 });
  jump = 0;
  device = new Device();
  server = new Server();
  globalThis.fetch = server.fetch as never;
});

test('the first taps bring a key, and the count is the answer plus what is still on its way', async () => {
  const c = open();
  await settle();
  taps(c, 5);
  assert.equal(c.shown, 5);
  await pass(4000);
  assert.equal(server.total, 5);
  const { key } = c.me;
  assert.ok(key);
  taps(c, 3);
  assert.equal(c.shown, 8);
  await pass(8000);
  assert.deepEqual(server.bodies.map((b) => [b.key, b.taps.length]), [[null, 5], [key, 3]]);
  assert.ok(server.bodies.every((b) => b.taps.at(-1)![0]! <= b.now));
  assert.deepEqual([c.shown, device.unsent, device.cookie], [8, 0, key]);
});

test('every tap has a time of its own, also of fingers landing together', async () => {
  const c = open();
  for (let i = 0; i < 4; i++) c.tap(i, i, 0);
  await pass(4000);
  assert.equal(server.total, 4);
});

test('a lost answer is asked for again, and the taps in it count once', async () => {
  const c = open();
  taps(c, 4);
  server.after = network;
  await pass(3000);
  taps(c, 2);
  assert.equal(c.shown, 6);
  assert.equal(c.online, false);
  server.after = () => {};
  await pass(30_000);
  assert.deepEqual([server.total, c.shown, c.online], [6, 6, true]);
});

test('what the server does not take yet goes again, and the number never drops meanwhile', async () => {
  const c = open();
  server.most = 5;
  taps(c, 12);
  for (let i = 0; i < 80; i++) {
    await pass(500);
    assert.equal(c.shown, 12);
  }
  assert.deepEqual([server.total, device.unsent], [12, 0]);
});

test('taps that could not be sent survive a reload, once', async () => {
  const a = open();
  taps(a, 7);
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
});

test('taps made just before a reload are there at once, and count once', async () => {
  const a = open();
  taps(a, 5);
  await pass(4000);
  taps(a, 3);
  a.leave();
  const b = open();
  assert.equal(b.shown, 8);
  taps(b, 2);
  // The first page may come back from the browser's memory and go on.
  taps(a, 1);
  await pass(60_000);
  assert.deepEqual([server.total, b.shown, a.shown], [11, 11, 11]);
});

test('taps too old for the server to remember are not reported again', async () => {
  const a = open();
  await settle();
  taps(a, 3);
  server.after = network;
  a.leave();
  await settle();
  close(a);
  server.after = () => {};
  mock.timers.setTime(Date.now() + 25 * 3_600_000);
  const b = open();
  await pass(30_000);
  taps(b, 1);
  await pass(30_000);
  assert.deepEqual(server.bodies.map((body) => body.taps.length), [3, 1]);
  assert.deepEqual([server.total, b.shown], [4, 4]);
});

test("setting the device's clock changes nothing", async () => {
  const c = open();
  taps(c, 3);
  jump = 3_600_000;
  taps(c, 3);
  await pass(4000);
  jump = -3_600_000;
  taps(c, 3);
  await pass(30_000);
  assert.equal(server.total, 9);
  const times = server.bodies.flatMap((b) => b.taps.map((t) => t[0]!));
  assert.deepEqual(times, times.toSorted((a, b) => a - b));
  assert.ok(times.at(-1)! < 10_000 && server.bodies.every((b) => b.taps.at(-1)![0]! <= b.now));
});

for (const status of [429, 500, 503])
  test(`a server that asks for a pause (${status}) gets it, whatever happens on the page`, async () => {
    const c = open();
    await settle();
    server.refuse = { status, retry: 40 };
    taps(c, 1);
    await pass(3000);
    assert.equal(server.asked, 1);
    for (let i = 0; i < 34; i++) {
      taps(c, 1, 0);
      if (i === 10) c.leave();
      if (i === 20) assert.equal(await c.name('Ada'), 'offline');
      if (i === 30) assert.equal(await c.forget(), false);
      await pass(1000);
    }
    assert.equal(server.asked, 1);
    assert.equal(c.shown, 35);
    server.refuse = null;
    await pass(20_000);
    assert.equal(server.total, 35);
  });

test('while the server makes up its mind the number stands, and then the server is right', async () => {
  const c = open();
  taps(c, 20);
  await pass(8000);
  server.say = 'follow';
  server.counts = false;
  taps(c, 10);
  await pass(8000);
  assert.equal(c.me.count, 20);
  assert.equal(c.shown, 30);
  server.say = undefined;
  taps(c, 1);
  assert.equal(c.shown, 31);
  await pass(8000);
  assert.equal(c.shown, 20);
});

test('a long wait is sent in parts the server accepts', async () => {
  const c = open();
  for (let i = 0; i < 1500; i++) c.tap(1, 1, 0);
  await pass(20_000);
  assert.equal(server.total, 1500);
  assert.ok(server.bodies.every((b) => b.taps.length <= 600));
});

// ---- One browser, one person ------------------------------------------------------------------------------------------

test('two tabs opened together are one person', async () => {
  const [a, b] = [open(), open()];
  taps(a, 2, 0);
  taps(b, 3, 0);
  await pass(20_000);
  assert.equal(server.people.size, 1);
  assert.deepEqual([server.total, a.shown, b.shown, open().shown], [5, 5, 5, 5]);
});

test('a second tab takes nothing from a page that is still being tapped', async () => {
  const a = open();
  taps(a, 1);
  await pass(4000);
  server.before = network;
  taps(a, 1);
  await pass(22_000);
  const b = open();
  await pass(400);
  server.before = () => {};
  taps(a, 1);
  assert.equal(a.shown, 3);
  await pass(60_000);
  assert.deepEqual([server.total, a.shown, b.shown], [3, 3, 3]);
});

test('a name given in one tab is known in the others, and stays', async () => {
  const [a, b] = [open(), open()];
  taps(a, 2);
  await pass(10_000);
  assert.equal(await a.name('Ada'), null);
  taps(b, 2);
  await pass(10_000);
  assert.deepEqual([a.me.name, b.me.name, open().me.name], ['Ada', 'Ada', 'Ada']);
});

test('a browser that forgot the page still has its count', async () => {
  const a = open();
  taps(a, 5);
  await pass(4000);
  await a.name('Ada');
  close(a);
  device.map.clear();
  const b = open();
  // Tapping before the answer must not make a second person.
  taps(b, 2);
  await pass(8000);
  assert.deepEqual([server.people.size, b.me.name, b.shown], [1, 'Ada', 7]);
});

for (const [what, fail] of [
  ['one bad moment of the connection', { before: '/api/me' }],
  ['a cookie whose answer is cut short', { cut: '/api/me' }],
  ['a server that does not answer at first', { before: '/me' }],
  ['a server whose answer is cut short', { cut: '/me' }],
] as [string, { before?: string; cut?: string }][])
  test(`${what} makes nobody a second person`, async () => {
    const a = open();
    taps(a, 4);
    await pass(4000);
    close(a);
    device.map.clear();
    let bad = 1;
    server.before = (path) => path === fail.before && bad-- > 0 && network();
    const { fetch } = server;
    globalThis.fetch = (async (url: string, init: never) => (url.endsWith(fail.cut!) && !(init as { body?: string })?.body !== (fail.cut === '/me') && bad-- > 0 ? new Response('{"key": "ke') : fetch(url, init))) as never;
    const b = open();
    await settle();
    taps(b, 1);
    assert.equal(b.shown, 1);
    await pass(40_000);
    assert.equal(bad <= 0, true, 'it did go wrong');
    assert.deepEqual([server.people.size, server.total, b.shown], [1, 5, 5]);
  });

test('leaving before the cookie has answered makes nobody a second person', async () => {
  const a = open();
  taps(a, 4);
  await pass(4000);
  close(a);
  device.map.clear();
  const cookie = door('/api/me');
  server.before = cookie.wait;
  const b = open();
  taps(b, 2);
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
  globalThis.fetch = (async (url: string, init: never) => (url === '/api/me' ? new Response('oh', { status: 500 }) : fetch(url, init))) as never;
  const c = open();
  taps(c, 3);
  await pass(60_000);
  assert.deepEqual([server.total, c.shown], [3, 3]);
});

test('a copy that failed is made again', async () => {
  const c = open();
  await settle();
  server.before = (path) => path === '/api/me' && network();
  taps(c, 2);
  await pass(4000);
  assert.equal(device.cookie, null);
  server.before = () => {};
  taps(c, 2);
  await pass(8000);
  assert.equal(device.cookie, c.me.key);
});

test('a copy that means nothing to the server is a stranger', async () => {
  device.cookie = 'old';
  const c = open();
  taps(c, 2);
  await pass(4000);
  assert.equal(server.total, 2);
  assert.equal(device.cookie, c.me.key);
});

test('a key the server no longer knows starts over, with nothing lost that was not counted', async () => {
  const [a, b] = [open(), open()];
  taps(a, 5);
  await pass(10_000);
  server.people.clear();
  taps(a, 2);
  taps(b, 1);
  await pass(30_000);
  assert.deepEqual([server.people.size, server.total, a.shown, b.shown], [1, 3, 3, 3]);
});

// ---- Forgetting -------------------------------------------------------------------------------------------------------

const nothing = () => [server.people.size, device.map.size, device.cookie];

test('forgetting leaves nothing, and whoever taps on is somebody new', async () => {
  const c = open();
  taps(c, 5);
  await pass(4000);
  const { key } = c.me;
  taps(c, 2);
  assert.equal(await c.forget(), true);
  await pass(20_000);
  assert.deepEqual([c.shown, ...nothing()], [0, 0, 0, null]);
  taps(c, 1);
  await pass(4000);
  assert.deepEqual([server.total, c.shown], [1, 1]);
  assert.notEqual(c.me.key, key);
});

test('forgetting while the first answer is on its way still forgets', async () => {
  const c = open();
  await settle();
  taps(c, 3);
  const answer = door('/tap');
  server.after = answer.wait;
  await pass(3000);
  assert.equal(server.total, 3);
  const done = c.forget();
  await pass(1000);
  answer.open();
  assert.equal(await done, true);
  await pass(20_000);
  assert.deepEqual([c.shown, ...nothing()], [0, 0, 0, null]);
});

test('forgetting while the cookie is still being asked deletes whom it names', async () => {
  const a = open();
  taps(a, 4);
  await pass(4000);
  close(a);
  device.map.clear();
  const cookie = door('/api/me');
  server.before = cookie.wait;
  const b = open();
  const done = b.forget();
  await pass(1000);
  cookie.open();
  assert.equal(await done, true);
  await pass(20_000);
  assert.deepEqual([b.shown, ...nothing()], [0, 0, 0, null]);
});

test('forgetting works when the answer that brought the key was lost', async () => {
  const c = open();
  taps(c, 4);
  server.after = (path) => path === '/tap' && network();
  await pass(3000);
  assert.deepEqual([server.total, c.me.key], [4, null]);
  await pass(10_000);
  server.after = () => {};
  assert.equal(await c.forget(), true);
  await pass(20_000);
  assert.deepEqual([c.shown, ...nothing()], [0, 0, 0, null]);
});

test('forgetting that does not work says so, and changes nothing', async () => {
  const c = open();
  taps(c, 4);
  await pass(4000);
  server.before = (path) => path === '/forget' && network();
  assert.equal(await c.forget(), false);
  server.before = () => {};
  assert.deepEqual([c.shown, open().shown, server.total], [4, 4, 4]);
  await settle();
  assert.equal(device.cookie, c.me.key, 'and the next page puts the copy back');
});

test('forgetting in one tab is forgetting in all of them', async () => {
  const [a, b] = [open(), open()];
  taps(a, 5);
  await pass(10_000);
  taps(b, 2);
  const answer = door('/tap');
  server.after = answer.wait;
  await pass(7000);
  const done = a.forget();
  await settle();
  answer.open();
  assert.equal(await done, true);
  await pass(20_000);
  assert.deepEqual([a.shown, b.shown, ...nothing()], [0, 0, 0, 0, null]);
});

// ---- Everything at once -----------------------------------------------------------------------------------------------

test('whatever the connection, the tabs and the reloads do, every tap counts once for one person', async () => {
  const [from, to] = (process.env.STORMS ?? '1-40').split('-').map(Number) as [number, number];
  for (let storm = from; storm <= to; storm++) {
    mock.timers.reset();
    mock.timers.enable({ apis: ['setTimeout', 'Date'], now: 1_800_000_000_000 });
    device = new Device();
    server = new Server();
    globalThis.fetch = server.fetch as never;
    let a = storm * 0x9e3779b9;
    const random = () => {
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), a | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
    const tabs = [open()];
    const any = () => tabs[Math.floor(random() * tabs.length)]!;
    const weather = [() => {}, () => {}, network, () => random() < 0.5 && network(), () => new Promise((done) => setTimeout(done, random() * 9000))];
    let made = 0;
    const story: string[] = [];
    const calm = () => {
      server.before = server.after = () => {};
      server.refuse = null;
      server.most = Infinity;
    };
    for (let step = 0; step < 60; step++) {
      const what = random();
      if (what < 0.02) {
        // One more visit, and a week later Safari has thrown away what the page had stored.
        calm();
        await pass(60_000, 1000);
        tabs.push(open());
        await pass(1000);
        tabs.splice(0).forEach(close);
        assert.equal(device.unsent, 0);
        device.map.clear();
        tabs.push(open());
        story.push('wiped');
      } else if (what < 0.07) {
        any().leave();
        story.push('hidden');
      } else if (what < 0.45) {
        const n = 1 + Math.floor(random() * 6);
        taps(any(), n, Math.floor(random() * 200));
        made += n;
        story.push(`${n} taps`);
      } else if (what < 0.55) {
        server.before = weather[Math.floor(random() * weather.length)]!;
        server.after = weather[Math.floor(random() * weather.length)]!;
        server.refuse = random() < 0.15 ? { status: random() < 0.5 ? 503 : 429, retry: 20 } : null;
        server.most = random() < 0.2 ? 3 : Infinity;
        story.push('weather');
      } else if (what < 0.65 && tabs.length < 4) {
        tabs.push(open());
        story.push('open');
      } else if (what < 0.8 && tabs.length > 1) {
        // Closed with a goodbye, or killed once its taps were on the device.
        const c = tabs.splice(Math.floor(random() * tabs.length), 1)[0]!;
        const goodbye = random() < 0.7;
        if (goodbye) c.leave();
        else await pass(500);
        close(c);
        story.push(goodbye ? 'close' : 'kill');
      } else {
        const ms = Math.floor(random() * 15_000);
        await pass(ms, 500);
        story.push(`${ms} ms`);
      }
      await settle();
      assert.ok(server.total <= made, `storm ${storm}: ${server.total} counted of ${made}`);
    }
    calm();
    await pass(180_000, 1000);
    const last = open();
    await pass(20_000, 1000);
    const end = { people: server.people.size, counted: server.total, shown: last.shown, everywhere: tabs.every((c) => c.shown === made), unsent: device.unsent };
    assert.deepEqual(end, { people: made ? 1 : 0, counted: made, shown: made, everywhere: true, unsent: 0 }, `storm ${storm}: ${story.join(', ')}`);
    for (const tab of device.tabs) close(tab.count);
  }
});
