// The leaderboard's order. The server's list may be some seconds old, and this browser knows more about itself.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { standings } from '../src/standings.ts';

const seen = (...of: Parameters<typeof standings>) => standings(...of).map(({ rank, name, count, you }) => `${rank} ${name} ${count}${you ? ' you' : ''}`);

test('whoever has just put a name on it stands where their count belongs', () => {
  // As on 28 December 2026: the list was from before "wow" had a name.
  assert.deepEqual(seen([['guugguugu', 42]], { name: 'wow', rank: 1 }, 103), ['1 wow 103 you', '2 guugguugu 42']);
});
test('taps the server has not counted yet move you up', () => {
  assert.deepEqual(seen([['a', 50], ['wow', 40]], { name: 'wow', rank: 2 }, 51), ['1 wow 51 you', '2 a 50']);
});
test('a draw shares the place, and the next one is left out', () => {
  assert.deepEqual(seen([['a', 9], ['b', 7]], { name: 'c', rank: 1 }, 9), ['1 a 9', '1 c 9 you', '3 b 7']);
});
test('a name just changed is not there twice', () => {
  assert.deepEqual(seen([['old', 80], ['a', 50]], { name: 'new', rank: 1 }, 81, new Set(['old'])), ['1 new 81 you', '2 a 50']);
});
test('below the end of a full list you keep the place the server gave you', () => {
  const top = Array.from({ length: 50 }, (_, i): [string, number] => [`n${i}`, 1000 - i]);
  const rows = seen(top, { name: 'wow', rank: 312 }, 20);
  assert.equal(rows.length, 51);
  assert.equal(rows.at(-1), '312 wow 20 you');
  const better = seen(top, { name: 'wow', rank: 312 }, 990);
  assert.equal(better[10], '11 n10 990');
  assert.equal(better[11], '11 wow 990 you');
});
test('without a name nobody is added', () => {
  assert.deepEqual(seen([['a', 5]], { name: null, rank: 1 }, 9), ['1 a 5']);
});
