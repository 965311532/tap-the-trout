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
    assert.equal(w.reach(n), w.worn);
    assert.equal(w.reach(n), null);
  }
  assert.equal(w.worn, SKINS.length - 1);
});
test('whoever tapped before there were skins gets the best one at once', () => {
  const w = new Wardrobe(memory());
  assert.equal(w.reach(103), at(100));
  assert.equal(w.reach(103), null);
});
test('it is still there next time, even if the count is not', () => {
  const store = memory();
  new Wardrobe(store).reach(600);
  const later = new Wardrobe(store);
  assert.deepEqual([later.worn, later.reach(3)], [at(500), null]);
});
test('whoever had chosen another skin in an earlier edition wears the best again, and nonsense is none', () => {
  for (const [kept, worn] of [['{"best":5,"worn":2}', 5], ['{', 0], ['{"best":99,"worn":98}', 0], ['null', 0]] as const) {
    const store = memory();
    store.setItem('skin', kept);
    assert.equal(new Wardrobe(store).worn, worn, kept);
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
test('the preview plays without changing the saved player or score', async () => {
  const store = memory();
  const saved = new Wardrobe(store);
  saved.reach(103);
  const before = [...store.map];
  const browser = { location: { search: '?preview=5000' }, localStorage: store };
  const old = Object.getOwnPropertyDescriptors(globalThis);
  try {
    Object.assign(globalThis, browser);
    const { device, preview } = await import('../src/device.ts?preview');
    assert.equal(preview, '5000');
    new Wardrobe(device).reach(Number(preview));
    device.setItem(QUIET, '1');
    assert.deepEqual([...store.map], before);
  } finally {
    for (const key of Object.keys(browser)) {
      if (old[key]) Object.defineProperty(globalThis, key, old[key]);
      else Reflect.deleteProperty(globalThis, key);
    }
  }
});
