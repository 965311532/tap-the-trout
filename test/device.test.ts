// What the page stores on, where a browser stores nothing.
import assert from 'node:assert/strict';
import { test } from 'node:test';

const refuse = () => {
  throw new DOMException('no', 'SecurityError');
};
for (const [what, storage] of [
  ['is missing', { value: null }],
  ['may not be touched', { get: refuse }],
  ['is full from the start', { value: { setItem: refuse, getItem: () => null, removeItem() {}, key: () => null, length: 0 } }],
] as [string, PropertyDescriptor][])
  test(`where the browser's storage ${what}, things last as long as the page`, async () => {
    Object.defineProperty(globalThis, 'localStorage', { configurable: true, ...storage });
    const { device } = (await import(`../src/device.ts?${encodeURIComponent(what)}`)) as typeof import('../src/device.ts');
    device.setItem('a', '1');
    device.setItem('b', '2');
    device.removeItem('a');
    assert.deepEqual([device.length, device.key(0), device.getItem('b'), device.getItem('a')], [1, 'b', '2', null]);
  });
