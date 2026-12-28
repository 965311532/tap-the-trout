// What tapping earns, and that nobody loses it.
import assert from 'node:assert/strict';
import { mock, test } from 'node:test';
import { Count } from '../src/count.ts';
import { SKINS, Wardrobe } from '../src/skins.ts';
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
  assert.equal(w.worn, SKINS.length - 1);
  assert.equal(w.next(25_001), null);
});
test('whoever tapped before there were skins gets the best one at once', () => {
  const w = new Wardrobe(memory());
  assert.equal(w.reach(103), at('Koi'));
  assert.equal(w.reach(103), null);
  assert.deepEqual([w.next(103)!.skin.name, w.next(103)!.left], ['Tiger', 147]);
});
test('they are still there next time, with the one chosen, even if the count is not', () => {
  const store = memory();
  const w = new Wardrobe(store);
  w.reach(600);
  w.wear(at('Cherry'));
  const later = new Wardrobe(store);
  assert.deepEqual([later.best, later.worn, later.reach(3)], [at('Abyss'), at('Cherry'), null]);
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
  assert.equal(new Wardrobe(store).worn, at('Koi'));
  assert.equal(store.getItem(QUIET), '1');
});
