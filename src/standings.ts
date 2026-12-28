// The leaderboard as it is shown: the server's list, which may be some seconds old, with what this browser knows of itself.
export type Row = { rank: number; name: string; count: number; you: boolean };
type Me = { name: string | null; rank: number | null };

/** The server sends no more than this many. */
const FULL = 50;

/** `former`: names this browser has just given up, which an older list still has. */
export function standings(top: [string, number][], me: Me, shown: number, former: ReadonlySet<string> = new Set()): Row[] {
  const list = top.filter(([name]) => name !== me.name && !former.has(name)).map(([name, count]) => ({ name, count, you: false }));
  const ranked = (all: typeof list): Row[] => all.map((row) => ({ ...row, rank: all.findIndex(({ count }) => count === row.count) + 1 }));
  if (!me.name) return ranked(list);
  const listed = top.find(([name]) => name === me.name)?.[1];
  const mine = { name: me.name, count: Math.max(listed ?? 0, shown), you: true };
  const last = list.at(-1);
  // Below the end of a full list only the server knows the place.
  if (listed === undefined && top.length >= FULL && last && mine.count < last.count) return [...ranked(list), { ...mine, rank: me.rank ?? top.length + 1 }];
  return ranked([...list, mine].sort((a, b) => b.count - a.count));
}
