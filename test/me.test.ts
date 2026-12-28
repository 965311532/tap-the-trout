// The cookie's copy of the key: only what looks like a key goes in or comes out.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { GET, POST } from '../api/me.js';

const url = 'https://www.tapthetrout.com/api/me';
const key = 'abcdefghijklmnopqrstuvw234';
const forged = [`${key}5`, key.slice(1), `${key.slice(1)};`, `${key}\n`, key.toUpperCase(), '', 'x; Domain=evil.example'];

test('the page gets back the key it gave', async () => {
  const { status, headers } = await POST(new Request(url, { method: 'POST', body: JSON.stringify({ key }) }));
  const cookie = headers.get('set-cookie')!;
  assert.deepEqual([status, cookie], [204, `trout=${key}; Path=/api/me; Max-Age=34560000; HttpOnly; Secure; SameSite=Strict`]);
  const answer = GET(new Request(url, { headers: { cookie: `other=1; ${cookie.split(';')[0]}` } }));
  assert.deepEqual([await answer.json(), answer.headers.get('cache-control')], [{ key }, 'no-store']);
});

test('nothing makes it forget the key', async () => {
  const { status, headers } = await POST(new Request(url, { method: 'POST', body: '{"key":null}' }));
  assert.equal(status, 204);
  assert.match(headers.get('set-cookie')!, /^trout=; .*Max-Age=0;/);
});

test('what is no key does not get in or out', async () => {
  for (const body of ['', 'null', '[]', '{}', '7', '{"key":7}', ...forged.map((key) => JSON.stringify({ key }))]) {
    const { status, headers } = await POST(new Request(url, { method: 'POST', body }));
    assert.deepEqual([status, headers.get('set-cookie')], [400, null], body);
  }
  for (const cookie of ['', 'a=b', `nottrout=${key}`, ...forged.filter((f) => !/\n/.test(f)).map((f) => `trout=${f}`)])
    assert.deepEqual(await GET(new Request(url, { headers: { cookie } })).json(), { key: null }, cookie);
});
