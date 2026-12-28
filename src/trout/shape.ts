// The trout in numbers. Coordinates are those of the drawing it is modelled on (tools/trout.png):
// x runs from the snout to the tail, y down, z towards the viewer, in the drawing's pixels.
// The page builds the mesh from here and tools/paint.ts paints the skin on the same surface.

type Curve = readonly (readonly [number, number])[];

export const SNOUT = 29.5;
export const TAIL = 676;
/** Straight line the spine follows at rest. */
export const AXIS = 163;
/** Where the lower jaw turns. */
export const HINGE = [104, 184] as const;

const TOP: Curve = [
  [29.5, 161], [30.3, 155.8], [31.5, 151.8], [36, 146.6], [42, 142.4], [54, 135.6], [66, 130.2], [78, 125.6], [90, 121.7], [102, 118.1],
  [114, 114.6], [138, 107.8], [162, 102], [186, 97.4], [210, 94], [246, 90.3], [282, 88.8], [314, 88.4], [342, 90],
  [378, 94.5], [414, 101], [438, 106], [462, 110.2], [498, 116.2], [534, 120.6], [566, 124.8], [594, 129.4],
  [614, 132], [640, 132.4], [660, 134], [676, 140],
];
const BOTTOM: Curve = [
  [29.5, 167.6], [30.3, 172], [31.5, 175.6], [36, 180.6], [42, 184.6], [54, 189.6], [66, 193.6], [78, 197], [90, 200], [102, 202.8],
  [126, 207.4], [150, 213], [174, 219], [198, 224.8], [222, 229.6], [246, 233], [282, 236.8], [318, 238.6], [342, 238.2],
  [366, 236.4], [390, 233.2], [414, 229.8], [450, 225.4], [474, 223.4], [498, 221], [522, 216.6], [546, 210],
  [570, 202.4], [594, 194.4], [612, 191.6], [640, 191.8], [660, 190], [676, 184],
];
/** Half the thickness, seen from above. */
const HALF: Curve = [
  [29.5, 0.5], [31, 4.6], [34, 8.4], [40, 12.6], [50, 17], [66, 21.6], [83, 25.6], [100, 29.6], [120, 34.2], [145, 39],
  [170, 42.4], [200, 45], [240, 47.6], [290, 48.6], [340, 47.4], [390, 44], [440, 39], [490, 32.6], [540, 25.6],
  [590, 18.6], [620, 14.4], [645, 9.6], [662, 5], [676, 1.4],
];
/** Height of the widest point. */
const WAIST: Curve = [
  [29.5, 164], [50, 162], [83, 160], [120, 161], [170, 162], [240, 164], [330, 166], [430, 166], [520, 165], [600, 163], [676, 162],
];
/** The line of the mouth, then a quiet row along the flank. */
const LIP: Curve = [
  [29.5, 164.6], [36, 165.8], [45, 168], [60, 172.8], [75, 179], [86, 184], [100, 187], [130, 189], [170, 190], [250, 190],
  [400, 185], [500, 178], [600, 170], [676, 163],
];
export const MOUTH_CORNER = 88;
/** Rear edge of the gill cover: height to x. */
const GILL: Curve = [
  [90, 144], [104, 145], [116, 147], [126, 150.5], [131, 156], [137, 161], [145, 166], [153, 169], [162, 170.4], [172, 168.6],
  [180, 164.6], [190, 157], [197, 148], [203, 137.5], [207, 129], [214, 124],
];

/** Smooth, never overshooting curve through the points (monotone cubic). */
export function curve(points: Curve): (x: number) => number {
  const n = points.length;
  const xs = points.map((p) => p[0]);
  const ys = points.map((p) => p[1]);
  const d: number[] = [];
  for (let i = 0; i < n - 1; i++) d.push((ys[i + 1]! - ys[i]!) / (xs[i + 1]! - xs[i]!));
  const m: number[] = [d[0]!];
  for (let i = 1; i < n - 1; i++) {
    const a = d[i - 1]!;
    const b = d[i]!;
    const h0 = xs[i]! - xs[i - 1]!;
    const h1 = xs[i + 1]! - xs[i]!;
    m.push(a * b <= 0 ? 0 : (3 * (h0 + h1)) / ((2 * h1 + h0) / a + (h1 + 2 * h0) / b));
  }
  m.push(d[n - 2]!);
  return (x) => {
    if (x <= xs[0]!) return ys[0]!;
    if (x >= xs[n - 1]!) return ys[n - 1]!;
    let i = 0;
    while (x > xs[i + 1]!) i++;
    const h = xs[i + 1]! - xs[i]!;
    const t = (x - xs[i]!) / h;
    const u = 1 - t;
    return (1 + 2 * t) * u * u * ys[i]! + t * u * u * h * m[i]! + t * t * (3 - 2 * t) * ys[i + 1]! + t * t * (t - 1) * h * m[i + 1]!;
  };
}

export const top = curve(TOP);
export const bottom = curve(BOTTOM);
export const half = curve(HALF);
export const waist = curve(WAIST);
export const lip = curve(LIP);
export const gillEdge = curve(GILL);
/** How square the back and how keeled the belly are along the body: 1 is an ellipse, less is squarer. */
const BACK = curve([[29.5, 0.8], [60, 0.72], [110, 0.76], [180, 0.88], [330, 0.94], [600, 0.95], [676, 1]]);
const BELLY = curve([[29.5, 0.8], [60, 0.98], [110, 1.02], [180, 0.9], [330, 0.82], [520, 0.92], [676, 1]]);

/** A point of the skin on the near side. turn: 0 on the back, π on the belly. */
export function skin(x: number, turn: number): [y: number, z: number] {
  const c = waist(x);
  const s = Math.max(0, Math.sin(turn));
  if (turn < Math.PI / 2) return [c - (c - top(x)) * Math.cos(turn), half(x) * s ** BACK(x)];
  return [c - (bottom(x) - c) * Math.cos(turn), half(x) * s ** BELLY(x)];
}

/** The turn at which the skin reaches a height. */
export function turnAt(x: number, y: number): number {
  const c = waist(x);
  const k = y < c ? (c - y) / (c - top(x)) : (c - y) / (bottom(x) - c);
  return Math.acos(Math.max(-1, Math.min(1, k)));
}

/** Distance along the skin from the back, for a table of turns, as a fraction of the half girth. */
export function girth(x: number, steps = 96): Float32Array {
  const out = new Float32Array(steps + 1);
  let [py, pz] = skin(x, 0);
  for (let i = 1; i <= steps; i++) {
    const [y, z] = skin(x, (i / steps) * Math.PI);
    out[i] = out[i - 1]! + Math.hypot(y - py, z - pz);
    py = y;
    pz = z;
  }
  const all = out[steps]! || 1;
  for (let i = 1; i <= steps; i++) out[i] = out[i]! / all;
  return out;
}

/** Texture coordinates of a point of the skin. */
export function paper(x: number, turn: number, girths: Map<number, Float32Array>): [u: number, v: number] {
  let g = girths.get(x);
  if (!g) {
    g = girth(x);
    girths.set(x, g);
  }
  const f = (turn / Math.PI) * (g.length - 1);
  const i = Math.min(g.length - 2, Math.floor(f));
  return [(x - SNOUT) / (TAIL - SNOUT), g[i]! + (g[i + 1]! - g[i]!) * (f - i)];
}

type P3 = readonly [number, number, number];
export interface Fin {
  name: string;
  /** Point of the spine it hangs from. */
  at: number;
  /** Root and tip of the rays, from the leading to the trailing one. */
  root: readonly P3[];
  tip: readonly P3[];
  /** Rays painted across it, and quads along them. */
  rays: number;
  long: number;
  /** Which way the sheet bends when water pushes it. */
  bend: P3;
  /** Bulge of the middle of the rays along the bend direction. */
  cup: number;
  paired?: boolean;
}

export const FINS: readonly Fin[] = [
  {
    name: 'dorsal', at: 360, rays: 13, long: 8, bend: [0, 0, 1], cup: 0,
    root: [[312, 92, 0], [336, 94, 0], [362, 98, 0], [390, 103, 0], [416, 108, 0]],
    tip: [[381, 25, 0], [389, 32, 0], [406, 50, 0], [424, 71, 0], [441, 96, 0]],
  },
  {
    name: 'adipose', at: 572, rays: 4, long: 5, bend: [0, 0, 1], cup: 0,
    root: [[556, 126, 0], [566, 128, 0], [576, 130, 0], [585, 132, 0]],
    tip: [[571, 115.5, 0], [586, 113.5, 0], [598, 116.5, 0], [599, 123, 0]],
  },
  {
    name: 'tail', at: 664, rays: 19, long: 10, bend: [0, 0, 1], cup: 0,
    root: [[640, 133, 0], [655, 138, 0], [666, 148, 0], [670, 162, 0], [666, 176, 0], [655, 186, 0], [640, 191, 0]],
    tip: [[737, 87.5, 0], [743, 101, 0], [738, 127, 0], [731, 156, 0], [735, 183, 0], [745, 207, 0], [748, 220, 0]],
  },
  {
    name: 'anal', at: 530, rays: 11, long: 6, bend: [0, 0, 1], cup: 0,
    root: [[492, 219, 0], [512, 215, 0], [532, 209, 0], [552, 202, 0], [574, 195, 0]],
    tip: [[569, 263.5, 0], [579, 264, 0], [588, 249, 0], [593, 228, 0], [594, 203, 0]],
  },
  {
    name: 'pelvic', at: 372, rays: 9, long: 6, bend: [0, 0.35, 1], cup: 3, paired: true,
    root: [[362, 228, 17], [370, 229, 18], [380, 228, 18.5], [390, 226.5, 18], [399, 224.5, 17]],
    tip: [[401, 279, 36], [409, 281, 37], [413, 268, 36], [412, 252, 33], [409, 236, 28]],
  },
  {
    name: 'pectoral', at: 168, rays: 12, long: 7, bend: [0, 0.6, 1], cup: 5, paired: true,
    root: [[158, 199, 33], [161, 197, 35], [165, 195, 37], [170, 194, 38.5], [176, 194, 39]],
    tip: [[208, 254, 74], [217, 255, 76], [221, 240, 75], [218, 222, 68], [211, 207, 58]],
  },
];

export const EYE = { x: 82.5, y: 150, r: 13.4, z: 19.4, deep: 9.6 } as const;

const bump = (d: number, r: number) => (d < r ? (1 - (d / r) ** 2) ** 2 : 0);
const step = (a: number, b: number, x: number) => {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/** The bones of the head, in pixels outwards. Broad forms; the fine lines are painted. */
export function bones(x: number, y: number): number {
  if (x > 200) return 0;
  const eye = Math.hypot(x - EYE.x, (y - EYE.y) * 1.05);
  const socket = -5.2 * bump(eye, 17) + 2.3 * Math.exp(-(((eye - 18.5) / 4.6) ** 2)) * (y < EYE.y + 8 ? 1 : 0.45);
  const below = lip(x) - y;
  // The upper jaw's plate runs along the mouth and ends in a rounded tip behind the eye.
  const plate = 2.6 * step(38, 52, x) * (1 - step(80, 91, x)) * step(-0.6, 1.4, below) * (1 - step(7, 12, below));
  const chin = below < 0 ? -2.2 * step(0, -5, below) * step(29.5, 44, x) * (1 - step(92, 126, x)) : 0;
  const cheek = 2.2 * bump(Math.hypot((x - 112) / 1.25, y - 172), 21);
  const cover = 3.4 * bump(Math.hypot((x - 148) / 0.8, (y - 160) / 1.7), 24);
  const temple = -1.8 * bump(Math.hypot((x - 112) / 1.6, y - 141), 15);
  return socket + plate + chin + cheek + cover + temple;
}

/** The scales end in an arc on the tail: how far from TAIL the body stops at a height. */
export const tailArc = (y: number) => 19 * Math.min(1, Math.abs((y - 162) / 27) ** 2.2);
