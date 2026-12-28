// Builds the trout's surfaces from shape.ts. Every vertex carries what the rig needs (see rig.ts):
// body: spine station, jaw weight, gill-cover weight
// fins: spine station of the ray's root, way along the ray, fin number (+ 0.5 on the far side), place across; and the root.
import { BufferAttribute, BufferGeometry } from 'three';
import { AXIS, bones, bottom, EYE, FINS, gillEdge, half, lip, MOUTH_CORNER, paper, skin, SNOUT, TAIL, tailArc, top, turnAt, waist } from './shape';

const UNIT = 100;
const MID = 350;
export const station = (x: number) => (x - SNOUT) / (TAIL - SNOUT);
export const toWorld = (x: number, y: number, z: number): [number, number, number] => [(x - MID) / UNIT, (AXIS - y) / UNIT, z / UNIT];

const smooth = (a: number, b: number, x: number) => {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

class Builder {
  position: number[] = [];
  uv: number[] = [];
  tint: number[] = [];
  rig: number[] = [];
  root: number[] = [];
  index: number[] = [];
  vertex(p: readonly [number, number, number], uv: readonly [number, number], tint: readonly [number, number, number], rig: readonly number[]) {
    this.position.push(...toWorld(...p));
    this.uv.push(...uv);
    this.tint.push(...tint);
    this.rig.push(...rig);
    return this.position.length / 3 - 1;
  }
  /** Two triangles; flip turns their face around. */
  quad(a: number, b: number, c: number, d: number, flip: boolean) {
    if (flip) this.index.push(a, c, b, b, c, d);
    else this.index.push(a, b, c, b, d, c);
  }
  build(weld: number) {
    const g = new BufferGeometry();
    g.setAttribute('position', new BufferAttribute(new Float32Array(this.position), 3));
    g.setAttribute('uv', new BufferAttribute(new Float32Array(this.uv), 2));
    g.setAttribute('color', new BufferAttribute(new Float32Array(this.tint), 3));
    g.setAttribute('rig', new BufferAttribute(new Float32Array(this.rig), 4));
    if (this.root.length) g.setAttribute('root', new BufferAttribute(new Float32Array(this.root), 3));
    g.setIndex(this.index);
    g.computeVertexNormals();
    if (weld) weldNormals(g, weld);
    return g;
  }
}

/** Vertices that share a place share a normal, so seams do not show. */
function weldNormals(g: BufferGeometry, count: number) {
  const p = g.getAttribute('position');
  const n = g.getAttribute('normal');
  const sums = new Map<string, [number, number, number]>();
  const key = (i: number) => `${Math.round(p.getX(i) * 4000)},${Math.round(p.getY(i) * 4000)},${Math.round(p.getZ(i) * 4000)}`;
  for (let i = 0; i < count; i++) {
    const s = sums.get(key(i)) ?? [0, 0, 0];
    s[0] += n.getX(i);
    s[1] += n.getY(i);
    s[2] += n.getZ(i);
    sums.set(key(i), s);
  }
  for (let i = 0; i < count; i++) {
    const [x, y, z] = sums.get(key(i))!;
    const l = Math.hypot(x, y, z) || 1;
    n.setXYZ(i, x / l, y / l, z / l);
  }
}

const EDGE = 160;
const HEAD = [29.5, 30, 30.8, 32, 34, 37, 41, 46, 52, 59, 66, 73, 80, MOUTH_CORNER, 95, 102, 109, 116, 123, 130, 137, 143, 149, 154, 158, EDGE];
const TRUNK = (() => {
  const xs = [EDGE, 162.5, 166, 171, 177];
  while (xs[xs.length - 1]! < TAIL - 12) xs.push(xs[xs.length - 1]! + (xs.length < 45 ? 8 : 9));
  xs.push(TAIL);
  return xs;
})();
const ABOVE = 19;
const BELOW = 13;

const WHITE = [1, 1, 1] as const;
const GILL_RED = [0.2, 0.03, 0.03] as const;

export function bodyGeometry(): BufferGeometry {
  const b = new Builder();
  // Both flanks and the rows of each straight column share one measurement. Discard these after the build.
  const girths = new Map<number, Float32Array>();
  // The columns lean so that one of them runs exactly along the rear edge of the gill cover.
  const lean = (x: number, edgeX: number) => x + (edgeX - EDGE) * (x <= EDGE ? smooth(92, EDGE, x) : 1 - smooth(EDGE, 236, x));
  const edgeAt = (part: number) => {
    let x = EDGE;
    for (let k = 0; k < 6; k++) x = gillEdge(skin(x, rowTurn(x, part))[0]);
    return x;
  };
  /** part 0…1 from the back to the lip, 1…2 from the lip to the belly. */
  const rowTurn = (x: number, part: number) => {
    const t = turnAt(x, lip(x));
    return part <= 1 ? t * part : t + (Math.PI - t) * (part - 1);
  };
  const rows: number[] = [];
  for (let j = 0; j <= ABOVE; j++) rows.push(j / ABOVE);
  const split = rows.length; // the lip belongs to both jaws, so its row is there twice
  for (let j = 0; j <= BELOW; j++) rows.push(1 + j / BELOW);
  const edges = rows.map(edgeAt);

  const sheets: number[][][][] = [];
  for (const [side, z] of [[0, 1], [1, -1]] as const) {
    sheets[side] = [];
    for (const [part, columns] of [HEAD, TRUNK].entries()) {
      const grid: number[][] = [];
      for (const column of columns) {
        const line: number[] = [];
        for (const [j, row] of rows.entries()) {
          let x = Math.min(TAIL, Math.max(SNOUT, lean(column, edges[j]!)));
          let turn = rowTurn(x, row);
          if (x > 610) {
            x -= tailArc(skin(x, turn)[0]) * smooth(610, TAIL, x);
            turn = rowTurn(x, row);
          }
          const [y, zz] = skin(x, turn);
          // Gill cover: a plate that ends in a free edge, with the shoulder tucked in behind it.
          const band = smooth(112, 134, y) * (1 - smooth(196, 209, y));
          const flap = part === 0 ? smooth(108, edges[j]!, x) ** 1.7 * band : 0;
          const tuck = part === 1 ? (1 - smooth(0, 13, x - edges[j]!)) * band : 0;
          const out = 1 + (flap * 3 - tuck * 2.2 + bones(x, y) * Math.sin(turn)) / Math.max(12, half(x));
          const jawBack = 1 - smooth(MOUTH_CORNER + 2, 130, x);
          const jaw = x <= MOUTH_CORNER ? (j >= split ? 1 : 0) : jawBack * smooth(-12, 13, y - lip(x));
          const mid = waist(x);
          line.push(b.vertex([x, mid + (y - mid) * (1 + (out - 1) * 0.4), zz * out * z], paper(x, turn, girths), WHITE, [station(x), jaw, flap, 0]));
        }
        grid.push(line);
      }
      for (let i = 0; i < grid.length - 1; i++)
        for (let j = 0; j < rows.length - 1; j++) {
          // Open between the lips; behind their corner a web of skin joins them.
          if (j === split - 1 && !(part === 0 && HEAD[i] === MOUTH_CORNER)) continue;
          b.quad(grid[i]![j]!, grid[i]![j + 1]!, grid[i + 1]![j]!, grid[i + 1]![j + 1]!, z < 0);
        }
      sheets[side]!.push(grid);
    }
  }
  // Close the tip of each jaw.
  const [near, far] = [sheets[0]![0]![0]!, sheets[1]![0]![0]!];
  for (let j = 0; j < rows.length - 1; j++) if (j !== split - 1) b.quad(near[j]!, near[j + 1]!, far[j]!, far[j + 1]!, true);
  const outer = b.position.length / 3;

  // Inside of the gill: from the free edge back to the shoulder.
  for (const [side, z] of [[0, 1], [1, -1]] as const) {
    const front = sheets[side]![0]!.at(-1)!;
    const back = sheets[side]![1]![0]!;
    const copy = (v: number) => {
      const at = (a: number[], n: number) => a.slice(v * n, v * n + n);
      b.position.push(...at(b.position, 3));
      b.uv.push(...at(b.uv, 2));
      b.tint.push(...GILL_RED);
      b.rig.push(...at(b.rig, 4));
      return b.position.length / 3 - 1;
    };
    const f = front.map(copy);
    const k = back.map(copy);
    for (let j = 0; j < rows.length - 1; j++) if (j !== split - 1) b.quad(f[j]!, f[j + 1]!, k[j]!, k[j + 1]!, z < 0);
  }

  // Inside of the mouth: a palate and a floor, a wall at the back, and a dark throat down the middle.
  const inner = HEAD.filter((c) => c <= MOUTH_CORNER);
  const arch = (x: number) => {
    const deep = (x - SNOUT) / (MOUTH_CORNER - SNOUT);
    const [y, z] = skin(x, turnAt(x, lip(x)));
    return { deep, y, z, rise: Math.min(5, z * 0.4) * (1 - deep * 0.6) };
  };
  const corner: number[][] = [];
  for (const jaw of [0, 1]) {
    const lines: number[][] = [];
    for (const x of inner) {
      const { deep, y, z, rise } = arch(x);
      const line: number[] = [];
      for (let q = 0; q <= 6; q++) {
        const w = 1 - q / 3;
        const dark = 1 - deep * 0.75;
        line.push(b.vertex([x, y + (1 - w * w) * (jaw ? rise : -rise), z * w * 0.985], [0.3, 0.96], [0.62 * dark, 0.21 * dark, 0.19 * dark], [station(x), jaw, 0, 0]));
      }
      lines.push(line);
    }
    for (let i = 0; i < lines.length - 1; i++)
      for (let q = 0; q < 6; q++) b.quad(lines[i]![q]!, lines[i]![q + 1]!, lines[i + 1]![q]!, lines[i + 1]![q + 1]!, jaw === 1);
    const { y, z } = arch(MOUTH_CORNER);
    corner.push(Array.from({ length: 7 }, (_, q) => b.vertex([MOUTH_CORNER, y, z * (1 - q / 3)], [0.3, 0.96], [0.05, 0.015, 0.015], [station(MOUTH_CORNER), jaw, 0, 0])));
  }
  for (let q = 0; q < 6; q++) b.quad(corner[0]![q]!, corner[0]![q + 1]!, corner[1]![q]!, corner[1]![q + 1]!, false);
  // Shut, the throat is folded on itself, so its normals are given rather than worked out.
  const throat = b.position.length / 3;
  for (const side of [1, -1]) {
    const lines = inner.slice(4).map((x) => {
      const { deep, y, rise } = arch(x);
      return Array.from({ length: 6 }, (_, k) => {
        const t = k / 5;
        const back = x + 30 * (1 - deep) * Math.sin(Math.PI * t) ** 0.8;
        return b.vertex([back, y + rise * (2 * t - 1), side * 0.6], [0.3, 0.96], [0.13 - 0.09 * deep, 0.022, 0.022], [station(back), t, 0, 0]);
      });
    });
    for (let i = 0; i < lines.length - 1; i++) for (let k = 0; k < 5; k++) b.quad(lines[i]![k]!, lines[i]![k + 1]!, lines[i + 1]![k]!, lines[i + 1]![k + 1]!, side < 0);
  }
  const g = b.build(outer);
  const count = g.getAttribute('position').count;
  for (let i = throat; i < count; i++) g.getAttribute('normal').setXYZ(i, 0, 0, i < (throat + count) / 2 ? 1 : -1);
  return g;
}

/** Point t (0…1) of a polyline with evenly spaced knots, rounded through them. */
function along(points: readonly (readonly [number, number, number])[], t: number): [number, number, number] {
  const f = Math.max(0, Math.min(1, t)) * (points.length - 1);
  const i = Math.min(points.length - 2, Math.floor(f));
  const u = f - i;
  const at = (k: number) => points[Math.max(0, Math.min(points.length - 1, k))]!;
  const out: [number, number, number] = [0, 0, 0];
  for (let c = 0; c < 3; c++) {
    const [a, b1, c1, d] = [at(i - 1)[c]!, at(i)[c]!, at(i + 1)[c]!, at(i + 2)[c]!];
    out[c] = 0.5 * (2 * b1 + (c1 - a) * u + (2 * a - 5 * b1 + 4 * c1 - d) * u * u + (3 * b1 - a - 3 * c1 + d) * u ** 3);
  }
  return out;
}

/** Fins share one texture: each has its own strip, rays running to the right. */
export function finGeometry(): BufferGeometry {
  const b = new Builder();
  FINS.forEach((fin, n) => {
    for (const z of fin.paired ? [1, -1] : [1]) {
      const across = fin.rays * 2;
      const grid: number[][] = [];
      for (let r = 0; r <= across; r++) {
        const t = r / across;
        const from = along(fin.root, t);
        const to = along(fin.tip, t);
        // The skin between two rays ends a little short of their tips.
        const reach = r % 2 ? 0.972 : 1;
        const line: number[] = [];
        for (let k = 0; k <= fin.long; k++) {
          const a = k / fin.long;
          const bulge = Math.sin(a * Math.PI) * fin.cup;
          const p = [0, 1, 2].map((c) => from[c]! + (to[c]! - from[c]!) * a * reach + fin.bend[c]! * bulge * (c === 1 ? -1 : 1)) as [number, number, number];
          p[2] *= z;
          line.push(b.vertex(p, [a, (n + 0.04 + t * 0.92) / FINS.length], WHITE, [station(from[0]), a, n + (z < 0 ? 0.5 : 0), t]));
          b.root.push(...toWorld(from[0], from[1], from[2] * z));
        }
        grid.push(line);
      }
      for (let r = 0; r < across; r++) for (let k = 0; k < fin.long; k++) b.quad(grid[r]![k]!, grid[r + 1]![k]!, grid[r]![k + 1]!, grid[r + 1]![k + 1]!, z < 0);
    }
  });
  return b.build(0);
}

/** Two shallow domes; the texture coordinates run from -1 to 1 across each. */
export function eyeGeometry(): BufferGeometry {
  const b = new Builder();
  const rings = 7;
  const around = 28;
  for (const z of [1, -1]) {
    const grid: number[][] = [];
    for (let i = 0; i <= rings; i++) {
      const lift = (i / rings) * (Math.PI / 2);
      const line: number[] = [];
      for (let k = 0; k <= around; k++) {
        const a = (k / around) * Math.PI * 2;
        const [cx, cy] = [Math.cos(a) * Math.sin(lift), Math.sin(a) * Math.sin(lift)];
        // The head narrows towards the snout and the brow, so the dome leans with it.
        const depth = EYE.z + EYE.deep * Math.cos(lift) + cx * 2.6 + cy * 1.2;
        line.push(b.vertex([EYE.x + cx * EYE.r, EYE.y + cy * EYE.r, depth * z], [cx, -cy], WHITE, [station(EYE.x), 0, 0, z]));
      }
      grid.push(line);
    }
    for (let i = 0; i < rings; i++) for (let k = 0; k < around; k++) b.quad(grid[i]![k]!, grid[i]![k + 1]!, grid[i + 1]![k]!, grid[i + 1]![k + 1]!, z < 0);
  }
  return b.build(b.position.length / 3);
}

/** Half height of the silhouette around the spine at a station, for hit testing. */
export const profile = (x: number) => ({ up: (AXIS - top(x)) / UNIT, down: (bottom(x) - AXIS) / UNIT });
