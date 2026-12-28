// The page's side of the count: nothing tapped is lost, and nothing is ever counted twice.
import assert from 'node:assert/strict';
import { beforeEach, mock, test } from 'node:test';
import { Count } from '../src/count.ts';

class Store {
  map = new Map<string, string>();
  get length() {
    return this.map.size;
  }
  key = (i: number) => [...this.map.keys()][i] ?? null;
  getItem = (k: string) => this.map.get(k) ?? null;
  setItem = (k: string, v: string) => void this.map.set(k, v);
  removeItem = (k: string) => void this.map.delete(k);
}

/** A small honest server: counts each run+seq once, whatever arrives. */
class Server {
  count = 0;
  bodies: { key: string | null; run: string; seq: number; now: number; taps: number[][] }[] = [];
  answers = new Map<string, unknown>();
  mode: 'ok' | 'lost' | 'busy' = 'ok';
  say: string | undefined;
  counts = true;
  cookie: string | null = null;
  fetch = async (url: string, init?: { body?: string }) => {
    const body = JSON.parse(init?.body ?? '{}');
    if (url === '/api/me') {
      if (!init?.body) return Response.json({ key: this.cookie });
      this.cookie = body.key;
      return new Response(null, { status: 204 });
    }
    if (url.endsWith('/me')) return body.key === 'k1' ? Response.json({ count: this.count, rank: 3, name: 'Me', ahead: null, every: 6000 }) : Response.json({}, { status: 401 });
    if (url.endsWith('/forget')) return Response.json({});
    this.bodies.push(body);
    if (this.mode === 'busy') return Response.json({ retry: 40 }, { status: 503 });
    const id = `${body.run}:${body.seq}`;
    if (!this.answers.has(id)) {
      if (this.counts) this.count += body.taps.length;
      this.answers.set(id, { ...(body.key ? {} : { key: 'k1' }), count: this.count, rank: 3, named: false, ahead: { name: 'Luca', count: 640 }, every: 6000, ...(this.say ? { say: this.say } : {}) });
    }
    if (this.mode === 'lost') throw new TypeError('network');
    return Response.json(this.answers.get(id));
  };
}

let store: Store;
let server: Server;
let jump = 0;
const open = () => {
  const start = Date.now();
  return new Count('https://count', store as never, () => Date.now() + jump, () => Date.now() - start);
};
const taps = (c: Count, n: number) => {
  for (let i = 0; i < n; i++) {
    c.tap(10 + i, 5, 0);
    mock.timers.tick(100);
  }
};
const pass = async (ms: number) => {
  for (let t = 0; t < ms; t += 250) {
    mock.timers.tick(250);
    for (let i = 0; i < 6; i++) await Promise.resolve();
    await new Promise<void>((done) => queueMicrotask(done));
  }
};

beforeEach(() => {
  mock.timers.reset();
  mock.timers.enable({ apis: ['setTimeout', 'Date'], now: 1_800_000_000_000 });
  jump = 0;
  store = new Store();
  server = new Server();
  globalThis.fetch = server.fetch as never;
});

test('the first taps bring a key, and the count is the answer plus what is still on its way', async () => {
  const c = open();
  taps(c, 5);
  assert.equal(c.shown, 5);
  await pass(4000);
  assert.equal(server.count, 5);
  assert.equal(c.me.key, 'k1');
  taps(c, 3);
  assert.equal(c.shown, 8);
  await pass(8000);
  assert.deepEqual(server.bodies.map((b) => [b.key, b.seq, b.taps.length]), [[null, 1, 5], ['k1', 2, 3]]);
  assert.ok(server.bodies.every((b) => b.taps.every((t) => t[0]! <= b.now)));
});

test('a lost answer is asked for again with the very same taps', async () => {
  const c = open();
  taps(c, 4);
  server.mode = 'lost';
  await pass(3000);
  taps(c, 2);
  assert.equal(c.shown, 6);
  assert.equal(c.online, false);
  server.mode = 'ok';
  await pass(30_000);
  assert.equal(server.count, 6);
  assert.equal(c.shown, 6);
  assert.deepEqual(server.bodies[1]!.taps, server.bodies[0]!.taps);
  assert.equal(server.bodies[1]!.seq, 1);
});

test('taps that could not be sent survive a reload, once', async () => {
  const a = open();
  taps(a, 7);
  server.mode = 'lost';
  a.leave();
  await pass(500);
  // The page is gone, and its timers with it.
  const later = Date.now() + 60_000;
  mock.timers.reset();
  mock.timers.enable({ apis: ['setTimeout', 'Date'], now: later });
  server.mode = 'ok';
  const b = open();
  assert.equal(b.shown, 7);
  await pass(30_000);
  assert.equal(server.count, 7);
  assert.equal(b.shown, 7);
  assert.equal(open().shown, 7);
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
  assert.equal(server.count, 11);
  assert.equal(b.shown, 11);
});

test('setting the device\'s clock changes nothing', async () => {
  const c = open();
  taps(c, 3);
  jump = 3_600_000;
  taps(c, 3);
  await pass(4000);
  jump = -3_600_000;
  taps(c, 3);
  await pass(30_000);
  assert.equal(server.count, 9);
  const times = server.bodies.flatMap((b) => b.taps.map((t) => t[0]!));
  assert.deepEqual(times, times.toSorted((a, b) => a - b));
  assert.ok(times.at(-1)! < 10_000 && server.bodies.every((b) => b.taps.at(-1)![0]! <= b.now));
});

test('a full server is left alone for as long as it asks', async () => {
  const c = open();
  server.mode = 'busy';
  taps(c, 3);
  await pass(38_000);
  assert.equal(server.bodies.length, 1);
  assert.equal(c.shown, 3);
  server.mode = 'ok';
  await pass(16_000);
  assert.equal(server.count, 3);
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

test('a long wait is sent in batches the server accepts', async () => {
  const c = open();
  server.mode = 'busy';
  for (let i = 0; i < 1500; i++) c.tap(1, 1, 0);
  server.mode = 'ok';
  await pass(60_000);
  assert.equal(server.count, 1500);
  assert.ok(server.bodies.every((b) => b.taps.length <= 600));
});

test('forgetting leaves nothing on the device', async () => {
  const c = open();
  taps(c, 5);
  await pass(4000);
  assert.equal(server.cookie, 'k1');
  assert.equal(await c.forget(), true);
  assert.equal(c.shown, 0);
  assert.equal(store.length, 0);
  assert.equal(server.cookie, null);
});

test('a browser that forgot the page still has its count', async () => {
  const a = open();
  taps(a, 5);
  await pass(4000);
  store.map.clear();
  const b = open();
  // Tapping before the answer must not make a second person.
  taps(b, 2);
  await pass(8000);
  assert.equal(b.me.key, 'k1');
  assert.equal(b.me.name, null);
  assert.equal(b.shown, 7);
  assert.deepEqual(server.bodies.map((x) => x.key), [null, 'k1']);
});

test('a copy that means nothing to the server is a stranger', async () => {
  server.cookie = 'old';
  const c = open();
  taps(c, 2);
  await pass(4000);
  assert.equal(c.me.key, 'k1');
  assert.equal(server.cookie, 'k1');
});
