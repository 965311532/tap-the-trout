// That the way goes on for ever, and that everybody on it can be read.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { SKINS } from '../src/skins.ts';
import { DAY, HINTS, Journey, LINES, NOISES, PEARLS, REMARKS, Script, today, TOAD, WAY, whereabouts } from '../src/story.ts';

const glyphs = JSON.parse(readFileSync(new URL('../src/world/glyphs.json', import.meta.url), 'utf8')) as Record<string, unknown>;
const memory = () => {
  const map = new Map<string, string>();
  return { map, getItem: (k: string) => map.get(k) ?? null, setItem: (k: string, v: string) => void map.set(k, v), removeItem: (k: string) => void map.delete(k) };
};

test('every slap is somewhere, and every place leads to the next, also after the last', () => {
  let before = whereabouts(0);
  assert.deepEqual(before, { place: 0, round: 0, from: 0, to: WAY[1] });
  for (let n = 1; n < 40_000; n++) {
    const now = whereabouts(n);
    assert.ok(now.from <= n && n < now.to, String(n));
    if (n < before.to) assert.deepEqual(now, before);
    else {
      assert.equal(now.from, before.to);
      assert.equal(now.place, (before.place + 1) % LINES.length);
      assert.equal(now.round, before.round + (now.place ? 0 : 1));
    }
    before = now;
  }
});
test('the way is kept, a hat falls once a day, and nonsense means the piazza', () => {
  const store = memory();
  const j = new Journey(store);
  for (let i = 0; i < 70; i++) j.go();
  assert.ok(j.visit(5));
  assert.ok(!j.visit(5));
  const later = new Journey(store);
  assert.deepEqual([later.taps, later.day], [70, 5]);
  assert.ok(!later.visit(5));
  assert.ok(later.visit(6));
  later.forget();
  assert.equal(store.map.size, 0);
  for (const kept of ['{', 'null', '{"taps":-4}', '{"taps":"many"}', '{"taps":1.5}']) {
    store.setItem('viaggio', kept);
    assert.equal(new Journey(store).taps, 0, kept);
  }
});
test('the day changes at midnight UTC', () => {
  const midnight = Date.UTC(2027, 0, 2);
  assert.equal(today(midnight) - today(midnight - 1), 1);
  assert.equal(today(midnight + DAY - 1), today(midnight));
});
test('everything said can be cut out of the letters there are, and is short enough to read while tapping', () => {
  const said = [...LINES.flat().map(([, it, en]) => [it, en]), ...REMARKS.map(([, it, en]) => [it, en]), ...Object.values(HINTS).map(([, it, en]) => [it, en]), ...PEARLS, ...TOAD, ...SKINS.slice(1).map(({ line }) => line)].flat();
  assert.ok(said.length > 200);
  for (const text of [...said, ...NOISES]) {
    assert.ok(text.length > 0 && text.length <= 72, `${text.length}: ${text}`);
    for (const c of text.toLocaleUpperCase('it').replace(/['‘“”"]/g, '’').replace('{N}', '123.456')) assert.ok(c === ' ' || c in glyphs, `no ${c} for: ${text}`);
  }
});
test('each place says all it has to say, in order, to somebody who taps five times a second', () => {
  LINES.forEach((lines, place) => {
    const script = new Script();
    script.enter(place);
    const length = WAY[place + 1]! - WAY[place]!;
    const heard = [];
    for (let i = 0; i < length; i++) {
      const line = script.next(i / length, length, 1, 1e6);
      if (line && lines.includes(line)) heard.push(line);
    }
    assert.deepEqual(heard, lines, `place ${place}`);
  });
});
