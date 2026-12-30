import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Gesture, Landings, QUICK } from '../src/gesture.ts';

const down = () => new Gesture({ x: 25, y: 30, at: 100 }, 8);

test('a little finger jitter is fine, but a hold is not a tap', () => {
  const finger = down();
  finger.move({ x: 28, y: 28, at: 165 });
  assert.equal(finger.quick, true);
  finger.move({ x: 25, y: 30, at: 100 + QUICK + 1 });
  assert.equal(finger.quick, false);
});

test('a swipe can come all the way back and still cannot score', () => {
  const finger = down();
  finger.move({ x: 33, y: 38, at: 115 });
  finger.move({ ...finger.start, at: 130 });
  assert.equal(finger.quick, false);
});

test('a flick after holding carries momentum, pausing before release does not', () => {
  const finger = down();
  finger.move({ x: 85, y: 10, at: 900 });
  finger.move({ x: 85, y: 10, at: 915 });
  assert.ok(finger.velocity().x > 600);
  assert.ok(finger.velocity().y < -200);
  finger.move({ x: 85, y: 10, at: 1100 });
  assert.deepEqual(finger.velocity(), { x: 0, y: 0 });
});

test('taps keep their landing order even if pixel reads and releases finish in reverse', () => {
  const queue = new Landings();
  const first = queue.reserve();
  const cancelled = queue.reserve();
  const last = queue.reserve();
  const taps: number[] = [];
  last(() => taps.push(3));
  cancelled();
  assert.deepEqual(taps, []);
  first(() => taps.push(1));
  assert.deepEqual(taps, [1, 3]);
});
