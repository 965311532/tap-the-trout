// What tapping earns, and that nobody loses it.
import assert from 'node:assert/strict';
import { mock, test } from 'node:test';
import { Count } from '../src/count.ts';
import { gift, Lake, today } from '../src/lake.ts';
import { PRO, SKINS, Wardrobe } from '../src/skins.ts';
import { QUIET } from '../src/device.ts';

const memory = () => {
  const map = new Map<string, string>();
  return { map, getItem: (k: string) => map.get(k) ?? null, setItem: (k: string, v: string) => void map.set(k, v), removeItem: (k: string) => void map.delete(k), key: (i: number) => [...map.keys()][i] ?? null, get length() { return map.size; } };
};
const at = (name: string) => SKINS.findIndex((skin) => skin.name === name);

test('each skin is earned once, at its tap, and put on', () => {
  const w = new Wardrobe(memory());
  const earned = Array.from({ length: 25_001 }, (_, n) => [n, w.reach(n)] as const).filter(([, skin]) => skin !== null);
  assert.deepEqual(earned.map(([n]) => n), [25, 100, 250, 500, 1000, 2500, 5000, 10_000, 25_000]);
  for (const n of [50_000, 100_000, 250_000, 500_000, PRO]) {
    assert.equal(w.next(n - 1)!.left, 1);
    assert.equal(w.reach(n - 1), null);
    assert.equal(w.reach(n), w.best);
    assert.equal(w.reach(n), null);
  }
  assert.equal(w.worn, SKINS.length - 1);
  assert.equal(w.next(PRO), null);
});
test('whoever tapped before there were skins gets the best one at once', () => {
  const w = new Wardrobe(memory());
  assert.equal(w.reach(103), at('Lantern'));
  assert.equal(w.reach(103), null);
  assert.deepEqual([w.next(103)!.skin.name, w.next(103)!.left], ['Warden', 147]);
});
test('they are still there next time, with the one chosen, even if the count is not', () => {
  const store = memory();
  const w = new Wardrobe(store);
  w.reach(600);
  w.wear(at('Briar'));
  const later = new Wardrobe(store);
  assert.deepEqual([later.best, later.worn, later.reach(3)], [at('Wisp'), at('Briar'), null]);
});
test('one that is not earned cannot be worn, nor can nonsense', () => {
  const w = new Wardrobe(memory());
  w.wear(3);
  assert.equal(w.worn, 0);
  for (const kept of ['{', '{"best":99,"worn":98}', '{"best":1,"worn":4}', 'null']) {
    const store = memory();
    store.setItem('skin', kept);
    assert.equal(new Wardrobe(store).worn, 0, kept);
  }
});
test('counting leaves the skin and the sound switch alone when a page opens', () => {
  const store = memory();
  new Wardrobe(store).reach(100);
  store.setItem(QUIET, '1');
  // It would go on reporting for ever, and the tests would never end.
  mock.timers.enable({ apis: ['setTimeout'] });
  new Count('https://nowhere.invalid', store, () => 1e12, () => 0);
  assert.equal(new Wardrobe(store).worn, at('Lantern'));
  assert.equal(store.getItem(QUIET), '1');
});
test('the preview opens at an earned threshold without changing the saved player or score', async () => {
  const store = memory();
  const saved = new Wardrobe(store);
  saved.reach(103);
  const before = [...store.map];
  const browser = { location: { search: '?preview=5000' }, localStorage: store };
  const old = Object.getOwnPropertyDescriptors(globalThis);
  try {
    Object.assign(globalThis, browser);
    const { device, preview } = await import('../src/device.ts?preview');
    const tour = new Wardrobe(device);
    tour.preview(Number(preview));
    assert.deepEqual([tour.best, tour.worn], [SKINS.length - 1, 7]);
    tour.wear(9);
    device.setItem(QUIET, '1');
    assert.deepEqual([...store.map], before);
  } finally {
    for (const key of Object.keys(browser)) {
      if (old[key]) Object.defineProperty(globalThis, key, old[key]);
      else Reflect.deleteProperty(globalThis, key);
    }
  }
});

test('one gift per UTC date, automatically worn, with earlier choices kept across reloads', () => {
  const store = memory();
  const lake = new Lake(store);
  const midnight = Date.UTC(2027, 0, 1);
  const first = today(midnight - 1);
  const second = today(midnight);
  assert.equal(first.until, 1);
  assert.notEqual(first.pearl, second.pearl);
  assert.notEqual(gift(first.id).name, gift(second.id).name);
  assert.ok(lake.visit(first));
  assert.equal(lake.worn, first.id);
  lake.wear(-1);
  const back = new Lake(store);
  assert.equal(back.number, lake.number);
  assert.ok(!back.visit(first));
  assert.equal(back.worn, -1);
  assert.ok(back.visit(second));
  assert.equal(back.worn, second.id);
  back.wear(first.id);
  const later = new Lake(store);
  assert.ok(!later.visit(second));
  assert.equal(later.worn, first.id);
  assert.deepEqual(later.kept, [second.id, first.id]);
  assert.ok(later.visit(today(midnight + 5 * 86_400_000)));
  assert.equal(later.kept.length, 3);
});

test('the public number replaces the local one, only numbers are accepted and forgetting clears everything', () => {
  const store = memory();
  const lake = new Lake(store);
  lake.visit(today(Date.now()));
  assert.ok(lake.identify(987654321012));
  for (const invalid of [undefined, 'abc', NaN, -1, 1e12, 1.1]) assert.ok(!lake.identify(invalid));
  assert.equal(new Lake(store).number, 987654321012);
  lake.forget();
  assert.equal(store.length, 0);
  assert.notEqual(lake.number, 987654321012);
  assert.deepEqual(lake.kept, []);
  assert.equal(lake.worn, -1);
});

test('every day changes both the ornament and the line, without accumulating duplicates', () => {
  const lake = new Lake(memory());
  let before = today(0);
  for (let day = 1; day < 365; day++) {
    const current = today(day * 86_400_000);
    assert.notEqual(gift(before.id).name, gift(current.id).name);
    assert.notEqual(before.pearl, current.pearl);
    lake.visit(current);
    before = current;
  }
  assert.equal(lake.kept.length, new Set(lake.kept).size);
});
