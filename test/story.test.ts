// That the story is told whole, in order, one line at a time, to everybody, wherever they come in.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { SKINS } from '../src/skins.ts';
import { ASIDES, BEATS, DAY, EDICTS, END, FACTS, NAMES, reading, Tale, today, type Beat } from '../src/story.ts';

const glyphs = JSON.parse(readFileSync(new URL('../src/world/glyphs.json', import.meta.url), 'utf8')) as Record<string, unknown>;
const memory = () => {
  const map = new Map<string, string>();
  return { map, getItem: (k: string) => map.get(k) ?? null, setItem: (k: string, v: string) => void map.set(k, v), removeItem: (k: string) => void map.delete(k) };
};
/** Everything said by the time of this many slaps. */
const listen = (tale: Tale, taps: number, signed = true) => {
  const heard: Beat[] = [];
  for (let beat = tale.go(taps, signed); beat; beat = tale.go(taps, signed)) heard.push(beat);
  return heard;
};

test('the beats are in order, and two things never happen at the same slap', () => {
  for (let i = 1; i < BEATS.length; i++) assert.ok(BEATS[i]!.at > BEATS[i - 1]!.at, `beat ${i} at ${BEATS[i]!.at}`);
  for (const beat of BEATS) assert.equal(!!beat.line, beat.to === undefined, `at ${beat.at}`);
});
test('the places follow each other, from the lake to the dawn', () => {
  assert.deepEqual(BEATS.filter(({ to }) => to !== undefined).map(({ to }) => to), [1, 2, 3, 4, 5]);
});
test('each new skin comes with a line', () => {
  for (const { at } of SKINS.slice(1)) assert.ok(BEATS.some((beat) => beat.at === at && beat.line), `skin at ${at}`);
});
test('whoever taps faster than they can read misses nothing', () => {
  const tale = new Tale(memory());
  assert.deepEqual(listen(tale, 0).map(({ at }) => at), [-3, -2, -1]);
  const heard = listen(tale, 2e6, false);
  assert.equal(heard.length, BEATS.length - 3);
  assert.equal(tale.go(1e9, false), null);
});
test('nobody is asked to sign twice', () => {
  const asks = (signed: boolean) => listen(new Tale(memory()), 700, signed).filter(({ unsigned }) => unsigned).length;
  assert.deepEqual([asks(true), asks(false)], [0, 1]);
});
test('the story is where it was left, in the same place, with what had happened', () => {
  const store = memory();
  const tale = new Tale(store);
  assert.ok(tale.fresh);
  listen(tale, 426);
  const later = new Tale(store);
  assert.ok(!later.fresh);
  assert.deepEqual([later.at, later.place, later.had('dark'), later.had('fire')], [426, 2, true, false]);
  assert.deepEqual(later.go(436, true)?.line?.[0], 'Da dentro.');
  later.forget();
  assert.equal(store.map.size, 0);
  assert.equal(later.at, -4);
});
test('whoever had taps before there was a story comes in where it has got to, and can catch up', () => {
  for (const [taps, place] of [[928, 3], [1769, 4], [2556, 4], [2780, 4], [3043, 5], [80_000, 5]] as const) {
    const store = memory();
    const tale = new Tale(store);
    tale.join(taps);
    assert.equal(tale.place, place, String(taps));
    assert.ok(tale.at <= taps && (tale.next?.at ?? Infinity) > taps);
    assert.ok(tale.facts.length >= 3, String(taps));
    assert.equal(new Tale(store).at, tale.at);
  }
});
test('nonsense means the beginning', () => {
  for (const kept of ['{', 'null', '1.5', 'many', '']) {
    const store = memory();
    store.setItem('storia', kept);
    assert.ok(new Tale(store).at <= 0, kept);
  }
});
test('the toad knows something at every point of the story, and never what has not happened yet', () => {
  for (const { at } of BEATS) {
    if (at < -1) continue;
    const tale = new Tale(memory());
    listen(tale, at);
    assert.ok(tale.facts.length > 0, String(at));
    assert.ok(tale.facts.every((fact) => fact.at <= at));
  }
  assert.ok(FACTS.filter(({ at }) => at >= END).length > 0);
});
test('everything said can be cut out of the letters there are, and read in under four seconds', () => {
  const said = [...BEATS.flatMap(({ line }) => (line ? [line] : [])), ...FACTS.map(({ line }) => line), ...EDICTS, ...Object.values(ASIDES), ...Object.values(NAMES)].flat();
  assert.ok(said.length > 250);
  for (const text of said) {
    assert.ok(text.length > 0 && reading(text) < 4, `${text.length}: ${text}`);
    for (const c of text.replace(/['‘]/g, '’')) assert.ok(c === ' ' || c in glyphs, `no ${c} for: ${text}`);
  }
});
test('the day changes at midnight UTC', () => {
  const midnight = Date.UTC(2027, 0, 2);
  assert.equal(today(midnight) - today(midnight - 1), 1);
  assert.equal(today(midnight + DAY - 1), today(midnight));
});
