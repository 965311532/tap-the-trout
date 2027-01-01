// What tapping earns, and that nobody loses it.
import assert from 'node:assert/strict';
import { mock, test } from 'node:test';
import { Count } from '../src/count.ts';
import { PRO, SKINS, Wardrobe } from '../src/skins.ts';
import { QUIET } from '../src/device.ts';

const memory = () => {
  const map = new Map<string, string>();
  return { map, getItem: (k: string) => map.get(k) ?? null, setItem: (k: string, v: string) => void map.set(k, v), removeItem: (k: string) => void map.delete(k), key: (i: number) => [...map.keys()][i] ?? null, get length() { return map.size; } };
};
/** The skin for this many taps. */
const at = (taps: number) => SKINS.findIndex((skin) => skin.at === taps);

test('each skin is earned once, at its tap, and put on', () => {
  const w = new Wardrobe(memory());
  const earned = Array.from({ length: 25_001 }, (_, n) => [n, w.reach(n)] as const).filter(([, skin]) => skin !== null);
  assert.deepEqual(earned.map(([n]) => n), [25, 100, 250, 500, 1000, 2500, 5000, 10_000, 25_000]);
  for (const n of [50_000, 100_000, 250_000, 500_000, PRO]) {
    assert.equal(w.reach(n - 1), null);
    assert.equal(w.reach(n), w.best);
    assert.equal(w.reach(n), null);
  }
  assert.equal(w.worn, SKINS.length - 1);
});
test('whoever tapped before there were skins gets the best one at once', () => {
  const w = new Wardrobe(memory());
  assert.equal(w.reach(103), at(100));
  assert.equal(w.reach(103), null);
});
test('they are still there next time, with the one chosen, even if the count is not', () => {
  const store = memory();
  const w = new Wardrobe(store);
  w.reach(600);
  w.wear(at(250));
  const later = new Wardrobe(store);
  assert.deepEqual([later.best, later.worn, later.reach(3)], [at(500), at(250), null]);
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
  assert.equal(new Wardrobe(store).worn, at(100));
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

test('thrown, she changes into the next one she has, and after the last starts again', () => {
  const w = new Wardrobe(memory());
  assert.equal(w.another(), null);
  w.reach(250);
  assert.deepEqual([w.another(), w.another(), w.another(), w.another()], [0, 1, 2, 3]);
});
