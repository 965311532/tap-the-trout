// Safari deletes whatever a page stores after a week without a visit, but not a cookie set by the site's own server.
// So the key to your count is kept in one as well. It goes nowhere else.
const cookie = (key, seconds) => `trout=${key}; Path=/api/me; Max-Age=${seconds}; HttpOnly; Secure; SameSite=Strict`;

/** @param {Request} request */
export function GET(request) {
  const key = /(?:^|; )trout=([a-z2-7]{26})(?:;|$)/.exec(request.headers.get('cookie') ?? '')?.[1] ?? null;
  return Response.json({ key }, { headers: { 'cache-control': 'no-store' } });
}

/** Keeps a key for 400 days, the longest a browser allows, or forgets it when there is none. @param {Request} request */
export async function POST(request) {
  const { key } = (await request.json().catch(() => null)) ?? {};
  if (key !== null && !/^[a-z2-7]{26}$/.test(key)) return new Response(null, { status: 400 });
  return new Response(null, { status: 204, headers: { 'set-cookie': key ? cookie(key, 34_560_000) : cookie('', 0) } });
}
