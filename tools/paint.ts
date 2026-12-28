// Paints the trout's skin on the surface described in ../src/trout/shape.ts, from the drawing in trout.png
// (U.S. Fish and Wildlife Service, public domain). The drawing gives the hues, the spots and where everything is;
// scales, rays, plates and edges are drawn again at the size a screen needs.
//   npm install && npm run paint     writes skin, relief and fins to ../src/trout/, each also at half the size, for phones
import sharp from 'sharp';
import { bottom, curve, EYE, FINS, gillEdge, girth, lip, skin, SNOUT, TAIL, tailArc, top, turnAt } from '../src/trout/shape.ts';

const here = new URL('.', import.meta.url).pathname;
const { data, info } = await sharp(`${here}trout.png`).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
const [w, h] = [info.width, info.height];
type Plane = Float32Array;
type Line = readonly (readonly [number, number])[];
const plane = (f: (x: number, y: number, i: number) => number): Plane => {
  const p = new Float32Array(w * h);
  for (let y = 0, i = 0; y < h; y++) for (let x = 0; x < w; x++, i++) p[i] = f(x, y, i);
  return p;
};
const smooth = (a: number, b: number, x: number) => {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const bell = (d: number, wide: number) => Math.exp(-((d / wide) ** 2));
const hash = (x: number, y: number) => {
  let n = Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263);
  n = Math.imul(n ^ (n >>> 13), 1274126177);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
};
const noise = (x: number, y: number) => {
  const [i, j] = [Math.floor(x), Math.floor(y)];
  const [u, v] = [smooth(0, 1, x - i), smooth(0, 1, y - j)];
  return mix(mix(hash(i, j), hash(i + 1, j), u), mix(hash(i, j + 1), hash(i + 1, j + 1), u), v);
};

function blur(p: Plane, sigma: number): Plane {
  const r = Math.ceil(sigma * 3);
  const k = new Float32Array(2 * r + 1);
  let all = 0;
  for (let i = -r; i <= r; i++) all += k[i + r] = Math.exp(-(i * i) / (2 * sigma * sigma));
  const pass = (src: Plane, step: number, length: number, lines: number, next: number) => {
    const out = new Float32Array(src.length);
    for (let l = 0; l < lines; l++)
      for (let n = 0, o = l * next; n < length; n++, o += step) {
        let s = 0;
        for (let i = Math.max(-r, -n); i <= Math.min(r, length - 1 - n); i++) s += src[o + i * step]! * k[i + r]!;
        out[o] = s / all;
      }
    return out;
  };
  return pass(pass(p, 1, w, h, w), w, h, w, 1);
}
/** Blur that ignores what the weight leaves out. */
function spread(p: Plane, weight: Plane, low: Plane, sigma: number): Plane {
  const sum = blur(plane((_x, _y, i) => p[i]! * weight[i]!), sigma);
  for (let i = 0; i < sum.length; i++) sum[i] = sum[i]! / Math.max(1e-7, low[i]!);
  return sum;
}
/** Smooth reading between pixels. */
const wx = new Float32Array(4);
const wy = new Float32Array(4);
function weights(out: Float32Array, t: number) {
  out[0] = ((-0.5 * t + 1) * t - 0.5) * t;
  out[1] = (1.5 * t - 2.5) * t * t + 1;
  out[2] = ((-1.5 * t + 2) * t + 0.5) * t;
  out[3] = (0.5 * t - 0.5) * t * t;
}
function at(p: Plane, x: number, y: number): number {
  x = Math.max(1, Math.min(w - 3, x - 0.5));
  y = Math.max(1, Math.min(h - 3, y - 0.5));
  const i = Math.floor(x);
  const j = Math.floor(y);
  weights(wx, x - i);
  weights(wy, y - j);
  let s = 0;
  for (let n = 0; n < 4; n++) for (let m = 0; m < 4; m++) s += p[(j + n - 1) * w + i + m - 1]! * wx[m]! * wy[n]!;
  return s;
}
function distance(line: Line, x: number, y: number) {
  let d = 1e9;
  for (let i = 0; i < line.length - 1; i++) {
    const a = line[i]!;
    const b = line[i + 1]!;
    const ex = b[0] - a[0];
    const ey = b[1] - a[1];
    const t = Math.max(0, Math.min(1, ((x - a[0]) * ex + (y - a[1]) * ey) / (ex * ex + ey * ey)));
    const px = x - a[0] - t * ex;
    const py = y - a[1] - t * ey;
    d = Math.min(d, px * px + py * py);
  }
  return Math.sqrt(d);
}
/** The colour being mixed, and what can be done to it. */
const c = new Float32Array(3);
const shade = (f: number) => {
  c[0]! *= f;
  c[1]! *= f;
  c[2]! *= f;
};
const tint = (r: number, g: number, b: number, t: number) => {
  c[0] = mix(c[0]!, r, t);
  c[1] = mix(c[1]!, g, t);
  c[2] = mix(c[2]!, b, t);
};
const vivid = (k: number) => {
  const grey = 0.3 * c[0]! + 0.59 * c[1]! + 0.11 * c[2]!;
  for (let i = 0; i < 3; i++) c[i] = grey + (c[i]! - grey) * k;
};

// ---- What the drawing says -------------------------------------------------------------------------------------
const raw = [0, 1, 2].map((k) => plane((_x, _y, i) => data[i * 4 + k]! / 255));
const light = plane((_x, _y, i) => 0.3 * raw[0]![i]! + 0.59 * raw[1]![i]! + 0.11 * raw[2]![i]!);
const solid = plane((_x, _y, i) => (data[i * 4 + 3]! > 200 ? 1 : 0));
const PECTORAL: Line = [[158, 188], [178, 187], [193, 192], [209, 200], [219, 212], [222, 246], [190, 244], [168, 222], [156, 204]];
const inside = (poly: Line, x: number, y: number) => {
  let odd = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [a, b] = [poly[i]!, poly[j]!];
    if (a[1] > y !== b[1] > y && x < ((b[0] - a[0]) * (y - a[1])) / (b[1] - a[1]) + a[0]) odd = !odd;
  }
  return odd;
};
const body = plane((x, y, i) => (solid[i]! && x > SNOUT + 1 && x < 668 && y > top(x) + 2.5 && y < bottom(x) - 2 && !inside(PECTORAL, x, y) ? 1 : 0));
/** Colour without spots: what is left when the dark marks are ignored. */
const calm = (mask: Plane, first: number, second: number, keep: number) => {
  const rough = spread(light, mask, blur(mask, first), first);
  const bright = plane((_x, _y, i) => mask[i]! * (light[i]! > rough[i]! * keep ? 1 : 0.02));
  const low = blur(bright, second);
  return raw.map((p) => spread(p, bright, low, second));
};
const wide = calm(body, 9, 11, 0.8);
const flank = calm(body, 6, 3.4, 0.84);
const close = calm(body, 4, 1.15, 0.78);
const sheet = calm(solid, 5, 2.2, 0.8);
/** Dark marks, less so where everything around is dark too. */
const marks = (field: Plane[], mask: Plane, calmer: number) => {
  const m = blur(plane((_x, _y, i) => (mask[i]! ? Math.max(0, 1 - light[i]! / Math.max(0.05, 0.3 * field[0]![i]! + 0.59 * field[1]![i]! + 0.11 * field[2]![i]!)) : 0)), 0.62);
  const around = blur(m, 7);
  return plane((_x, _y, i) => m[i]! - calmer * around[i]!);
};
const bodyMarks = marks(flank, body, 0.5);
const finMarks = marks(sheet, solid, 0.5);

// ---- The body ----------------------------------------------------------------------------------------------------
const [W, H] = [2048, 640];
const out = new Float32Array(W * H * 3);
const relief = new Float32Array(W * H);
const lateral = curve([[150, 140], [250, 141], [350, 145], [450, 151], [560, 158], [676, 161]]);
/** The colours a rainbow trout has from the back (0) to the belly (1), under the hues of the drawing. */
const hue = [0, 1, 2].map((k) =>
  curve(
    ([
      [0, 0.25, 0.27, 0.13], [0.1, 0.3, 0.32, 0.15], [0.2, 0.42, 0.41, 0.2], [0.3, 0.62, 0.56, 0.31], [0.38, 0.8, 0.68, 0.47], [0.45, 0.91, 0.66, 0.58],
      [0.52, 0.92, 0.62, 0.58], [0.6, 0.91, 0.76, 0.7], [0.7, 0.86, 0.84, 0.77], [0.82, 0.92, 0.9, 0.85], [1, 0.97, 0.96, 0.93],
    ] as const).map((row) => [row[0], row[k + 1]!] as const),
  ),
);

/** Spots on the back, which the drawing cannot show or shows as a blur: scattered, never touching. */
const back: { x: number; g: number; r: number; k: number }[] = [];
for (let n = 0; n < 16000; n++) {
  const [x, g] = [mix(56, 664, hash(n, 1)), 62 * hash(n, 2)];
  const r = mix(1.35, 2.75, hash(n, 3) ** 1.4) * mix(0.7, 1, smooth(40, 200, x));
  if (back.every((s) => Math.hypot(s.x - x, s.g - g) > 3.4 + r + s.r)) back.push({ x, g, r, k: n });
}
/** How much of a scattered spot covers this place. */
function scattered(near: typeof back, x: number, g: number): number {
  let on = 0;
  for (const s of near) {
    if (Math.abs(g - s.g) > 6) continue;
    // Overlapping discs make each one a little different.
    for (let b = 0; b < 3; b++) {
      const a = hash(s.k, 10 + b) * 6.283;
      const away = b ? s.r * mix(0.35, 0.95, hash(s.k, 20 + b)) : 0;
      const r = s.r * (b ? mix(0.4, 0.75, hash(s.k, 30 + b)) : 0.86);
      on = Math.max(on, 1 - smooth(r - 0.32, r + 0.32, Math.hypot(x - s.x - Math.cos(a) * away, g - s.g - Math.sin(a) * away)));
    }
  }
  return on;
}

const PREOPERCLE: Line = [[118.5, 141], [121, 150], [120.5, 162], [116, 171.5], [107, 178]];
const OPERCLE: Line = [[131.5, 144], [134, 156], [134, 170], [131, 181], [126, 190.5]];
const PLATE: Line = [[42, 162.6], [54, 165.4], [66, 168.4], [76, 172.6], [83, 177.6], [87.4, 183.6]];
const LIPS: Line = [[30, 164.4], [36, 165.8], [45, 168], [60, 172.8], [75, 179], [86, 184.4], [90, 187.4]];
const GILL: Line = Array.from({ length: 24 }, (_, i) => [gillEdge(112 + i * 4.1), 112 + i * 4.1] as const);
const NOSTRILS = [[50.6, 147.4, 2.3, 1.5], [55.2, 148.9, 1.6, 1.15]] as const;

for (let tx = 0; tx < W; tx++) {
  const x = SNOUT + ((tx + 0.5) / W) * (TAIL - SNOUT);
  const table = girth(x, 256);
  let half = 0;
  let [py, pz] = skin(x, 0);
  for (let i = 1; i <= 64; i++) {
    const [y, z] = skin(x, (i / 64) * Math.PI);
    half += Math.hypot(y - py, z - pz);
    [py, pz] = [y, z];
  }
  const lateralG = table[Math.round((turnAt(x, lateral(x)) / Math.PI) * 256)]!;
  const near = back.filter((s) => Math.abs(s.x - x) < 6);
  let step = 0;
  for (let ty = 0; ty < H; ty++) {
    const g = (ty + 0.5) / H;
    while (step < 255 && table[step + 1]! < g) step++;
    const turn = ((step + (g - table[step]!) / Math.max(1e-6, table[step + 1]! - table[step]!)) / 256) * Math.PI;
    const y = skin(x, turn)[0];
    const yy = Math.max(top(x) + 7, Math.min(bottom(x) - 5, y));
    const edge = gillEdge(y);
    const gill = x > 215 ? 99 : distance(GILL, x, y) * (x < edge ? -1 : 1);
    const gillBand = smooth(110, 124, y) * (1 - smooth(200, 210, y));
    const head = 1 - smooth(-1, 5, x - Math.min(edge, 172));
    const height = Math.max(0, Math.min(1, (y - top(x)) / (bottom(x) - top(x))));

    // The drawing darkens towards its outline to look round. Here the light does that, so the hues carry on instead.
    const over = 1 - smooth(0.05, 0.24, height);
    const under = smooth(0.8, 0.95, height);
    const rim_ = Math.max(over, under);
    const share_ = mix(mix(0.42, 0.34, head), 0.72, rim_);
    for (let k = 0; k < 3; k++) {
      let v = at(flank[k]!, x, yy);
      if (rim_) v = mix(v, at(wide[k]!, x, yy), rim_);
      if (head && rim_ < 1) v = mix(v, at(close[k]!, x, yy), head * 0.75 * (1 - rim_));
      c[k] = mix(v, hue[k]!(g), share_);
    }
    vivid(1.14);
    let rise = 0.5;

    // Scales: overlapping discs in staggered rows, free edge towards the tail.
    const scaly = (1 - head) * (1 - smooth(TAIL - 12, TAIL - 2, x + tailArc(y)));
    if (scaly > 0.001) {
      const cx = x / 3.55;
      const cy = ((g - lateralG) * half) / 2.72;
      let best = -9;
      let e = 1;
      let id = 0;
      for (let r = Math.floor(cy) - 1; r <= Math.floor(cy) + 2; r++) {
        const shift = r & 1 ? 0.5 : 0;
        for (let q = Math.floor(cx) - 2; q <= Math.floor(cx) + 1; q++) {
          const dx = cx - (q + shift);
          const d = Math.hypot(dx / 1.02, (cy - r) / 0.86);
          if (d < 1 && dx > best) {
            best = dx;
            e = d;
            id = hash(q, r);
          }
        }
      }
      const rim = smooth(0.62, 0.9, e) * (1 - smooth(0.965, 1, e) * 0.5);
      const heart = 1 - smooth(0.2, 0.75, e);
      const dark = 1 - smooth(0.24, 0.62, height);
      const belly = smooth(0.8, 0.95, g);
      const gain = (mix(rim * 0.2 - heart * 0.09, heart * 0.42 * (0.35 + id) - rim * 0.13, dark) * mix(1, 0.4, belly) + (id - 0.5) * 0.09) * scaly;
      shade(1 + gain);
      for (let k = 0; k < 3; k++) c[k]! += Math.max(0, gain) * 0.1;
      rise += (e * 0.26 - 0.12 + (id - 0.5) * 0.05) * scaly * mix(1, 0.6, belly);
      // Pores of the lateral line.
      const pore = bell((g - lateralG) * half, 0.8) * smooth(0.25, 0.5, 0.5 - Math.abs(((x / 7.1) % 1) - 0.5)) * scaly;
      shade(1 - 0.3 * pore);
      rise -= 0.12 * pore;
    }

    // Where the scales give way to the tail, the skin already has the colour and the rays of the fin.
    const end = x < 620 ? 0 : smooth(TAIL - 34, TAIL - 9, x + tailArc(y) + 16 * (noise(y / 2.9, x / 9) - 0.5));
    if (end) {
      const ray = ((162 + (y - 162) / (1 + 0.012 * (x - 640)) - 133) / 58) * 19;
      const bone = 1 - smooth(0.05, 0.25, Math.abs((((ray % 1) + 1.5) % 1) - 0.5));
      const [fx, fy] = [Math.max(x + 14, 690), y + (y - 162) * 0.2];
      tint(at(sheet[0]!, fx, fy) * 0.97, at(sheet[1]!, fx, fy) * 0.92, at(sheet[2]!, fx, fy) * 0.8, end);
      shade(mix(1, mix(1.02, 0.92, bone), end));
      rise += 0.08 * bone * end;
    }

    // The head's plates and lines.
    let clear = Math.min(1, smooth(1.4, 3.2, Math.abs(gill)));
    if (x < 180) {
      const on = 1 - smooth(edge - 1, edge + 1, x);
      const pre = distance(PREOPERCLE, x, y);
      const ope = distance(OPERCLE, x, y);
      const plate = distance(PLATE, x, y);
      const mouth = distance(LIPS, x, y);
      const fade = 0.5 + 0.5 * noise(x / 9, y / 9);
      const dark = (0.3 * bell(pre - 0.9, 1.1) * fade + 0.36 * bell(ope - 0.7, 1.15) * fade + 0.5 * bell(plate, 0.95) + 0.72 * bell(mouth, 1.15)) * on;
      c[0]! *= 1 - dark * 0.82;
      c[1]! *= 1 - dark;
      c[2]! *= 1 - dark;
      rise += on * (-0.24 * bell(pre - 0.6, 1.3) - 0.26 * bell(ope - 0.4, 1.3) - 0.26 * bell(plate, 1.3) - 0.4 * bell(mouth, 1.4) + 0.1 * (noise(x / 5, y / 4) - 0.5));
      clear = Math.min(clear, smooth(1.4, 3.2, Math.min(pre, ope, plate, mouth)));
      // Dark ring the eye sits in.
      const eye = Math.hypot(x - EYE.x, y - EYE.y);
      tint(0.17, 0.13, 0.08, 0.9 * (1 - smooth(13.5, 18.5, eye)));
      clear *= smooth(16, 18, eye);
      for (const [nx, ny, rx, ry] of NOSTRILS) {
        const d = Math.hypot((x - nx) / rx, (y - ny) / ry);
        const hole = 1 - smooth(0.75, 1.15, d);
        shade(1 - 0.85 * hole);
        rise += 0.1 * bell(d - 1.5, 0.4) - 0.35 * hole;
      }
    }
    // Free edge of the gill cover: a pale rim, a dark line, then its shadow on the shoulder.
    const rim = bell(gill + 2.3, 1.25) * gillBand;
    const cut = bell(gill - 0.3, 1.05) * gillBand;
    tint(0.93, 0.8, 0.68, rim * 0.6);
    tint(0.23, 0.12, 0.07, cut * 0.9);
    if (gill > 0) shade(1 - 0.42 * Math.exp(-gill / 5) * gillBand);
    rise += rim * 0.12 - cut * 0.3;

    // Spots: the drawing's own, cut sharp, and the scattered ones above them.
    const from = mix(0.37, 0.26, smooth(300, 480, x));
    const share = x < 175 ? smooth(0.25, 0.33, height) : smooth(from, from + 0.07, height + 0.08 * (noise(x / 7, 3) - 0.5));
    let spot = 0;
    if (share > 0) spot = smooth(0.12, 0.2, at(bodyMarks, x, y)) * share * smooth(0, 7, bottom(x) - 5 - y) * (1 - smooth(0.78, 0.88, g));
    if (share < 1 && g * half < 70) spot = Math.max(spot, scattered(near, x, g * half) * (1 - share));
    spot *= clear * 0.94 * (x < 92 && y > lip(x) - 1 ? 0 : 1);
    tint(0.115 + c[0]! * 0.06, 0.095 + c[1]! * 0.06, 0.05 + c[2]! * 0.06, spot);

    out.set(c, (ty * W + tx) * 3);
    relief[ty * W + tx] = rise;
  }
}
const bytes = (f: Float32Array) => {
  const b = Buffer.allocUnsafe(f.length);
  for (let i = 0; i < f.length; i++) b[i] = Math.max(0, Math.min(255, Math.round(f[i]! * 255)));
  return b;
};
const save = async (name: string, f: Float32Array, width: number, height: number, channels: 1 | 3 | 4, quality: number) => {
  const picture = sharp(bytes(f), { raw: { width, height, channels } });
  for (const [size, wide] of [['', width], ['-small', width / 2]] as const) {
    const done = await picture.clone().resize(wide).webp({ quality, alphaQuality: 70, smartSubsample: true, effort: 5 }).toFile(`${here}../src/trout/${name}${size}.webp`);
    console.log(name + size, done.size, 'bytes');
  }
};

// ---- The fins: one strip each, rays running from left to right --------------------------------------------------------
const [FW, FH] = [512, 144];
const fins = new Float32Array(FW * FH * FINS.length * 4);
const along = (points: readonly (readonly [number, number, number])[], t: number, k: number) => {
  const f = Math.max(0, Math.min(1, t)) * (points.length - 1);
  const i = Math.min(points.length - 2, Math.floor(f));
  return mix(points[i]![k]!, points[i + 1]![k]!, f - i);
};
FINS.forEach((fin, n) => {
  const strong = { dorsal: 1, adipose: 1, tail: 1, anal: 0.85, pelvic: 0.6, pectoral: 0.75 }[fin.name]!;
  const low = fin.name === 'pelvic' || fin.name === 'anal';
  for (let py = 0; py < FH; py++) {
    const t = Math.max(0, Math.min(1, ((py + 0.5) / FH - 0.04) / 0.92));
    const inner = mix(0.03, 0.97, t);
    const [x0, y0, x1, y1] = [along(fin.root, inner, 0), along(fin.root, inner, 1), along(fin.tip, inner, 0), along(fin.tip, inner, 1)];
    const ray = t * fin.rays;
    const wispy = 0.4 + noise(Math.floor(ray) * 3.7, n * 7);
    for (let px = 0; px < FW; px++) {
      const a = (px + 0.5) / FW;
      const [x, y] = [mix(x0, x1, Math.min(0.955, a)), mix(y0, y1, Math.min(0.955, a))];
      // The drawing has a pale seam where the tail begins; the colour from just behind it is used there.
      const past = fin.name === 'tail' ? Math.max(0, 0.27 - a) : 0;
      for (let k = 0; k < 3; k++) c[k] = at(sheet[k]!, x + (x1 - x0) * past, y + (y1 - y0) * past);
      if (fin.name === 'dorsal' || fin.name === 'adipose') tint(0.6, 0.52, 0.3, 0.38);
      vivid(1.08);
      // Rays fork halfway out.
      const fork = 0.24 * smooth(0.38, 0.95, a);
      const side = Math.min(Math.abs(((ray + fork + 0.5) % 1) - 0.5), Math.abs(((ray - fork + 0.5) % 1) - 0.5));
      const bone = 1 - smooth(0.05, 0.2, side);
      const joints = 0.5 + 0.5 * Math.cos(a * fin.long * 38);
      const line = bone * (0.75 - 0.2 * joints) * smooth(0, 0.12, a);
      for (let k = 0; k < 3; k++) c[k]! *= mix(1.05, 0.8 - 0.06 * k, line);
      const spot = smooth(0.12, 0.2, at(finMarks, x, y)) * strong;
      tint(0.17, 0.12, 0.06, spot * 0.88);
      // White leading edges low down, as trout have.
      if (low) tint(0.95, 0.95, 0.95, (1 - smooth(0.03, 0.09, t)) * 0.75);
      const ragged = 0.012 + 0.05 * (1 - bone) * wispy;
      const i = ((n * FH + py) * FW + px) * 4;
      fins.set(c, i);
      fins[i + 3] = (1 - 0.34 * (1 - bone) * smooth(0.25, 0.95, a) * (1 - spot)) * (1 - smooth(1 - ragged - 0.012, 1 - ragged, a));
    }
  }
});
await Promise.all([save('skin', out, W, H, 3, 74), save('relief', relief, W, H, 1, 58), save('fins', fins, FW, FH * FINS.length, 4, 76)]);
