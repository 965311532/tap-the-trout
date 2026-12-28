// The drowned keep. Paint the far shore once, preserving the cutout around every spire and pine.
// Only the red channel carries the light from the windows. The scene can light them at dusk.
import sharp from 'sharp';

const width = 1280,
  height = 768;
let seed = 16441;
const rand = () => (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296;
const between = (lo: number, hi: number) => lo + (hi - lo) * rand();
const layers: string[] = [];
const path = (d: string, c: string, a = 1) => layers.push(`<path d="${d}" fill="${c}" opacity="${a}"/>`);
const box = (x: number, y: number, w: number, h: number, c: string, a = 1) => path(`M${x} ${y}h${w}v${h}h-${w}Z`, c, a);
function pine(x: number, foot: number, h: number, c: string) {
  const top = foot - h,
    lean = between(-0.09, 0.09) * h;
  let d = '';
  for (const side of [-1, 1]) {
    d += `M${x + lean} ${top}`;
    for (let t = 0.05; t < 0.99; t += between(0.025, 0.095)) {
      const w = h * side * Math.pow(t, 0.72) * between(0.09, 0.21);
      const u = x + lean * (1 - t),
        v = top + t * h;
      d += `L${u + w} ${v + 0.09 * h}l${-w * 0.32} ${-h * 0.02}l${w * 0.09} ${0.036 * h}L${u + w * 0.34} ${v + h * 0.045}`;
    }
    d += `L${x} ${foot + h * 0.1}Z`;
  }
  path(d, c);
}
function ridge(base: number, slope: number, rough: number, colour: string, trees: number) {
  const points: number[] = [];
  let y = 0;
  for (let i = 0; i <= width; i += 4) {
    y = 0.88 * y + between(-rough, rough);
    const v = base + y - slope * Math.abs(1 - (2 * i) / width) + Math.sin(i * 0.031) * rough + Math.sin(i * 0.012 + base) * rough * 1.6;
    points.push(v);
    if (trees && rand() < 0.75) pine(i, v + 6, between(0.2, 1.3) * trees, colour);
  }
  path('M0 800' + points.map((v, i) => `L${4 * i} ${v}`).join('') + 'V800Z', colour);
}
ridge(669, 185, 10, '#4356a3', 0);
ridge(699, 127, 7, '#253974', 24);
ridge(726, 101, 5, '#182550', 52);

function light(x: number, y: number, w: number, h: number) {
  path(`M${x - w / 2} ${y}v${h}h${w}v-${h}l-${w / 2} -${w}Z`, '#ffb457', between(0.62, 1));
  box(x - w / 5, y, w * 0.4, h, '#fff2b0');
}
function tower(x: number, y: number, w: number, base: number, roof: number, lit = true) {
  const l = x - w / 2,
    r = l + w,
    tip = y - roof;
  box(l, y, w, base - y, 'url(#stone)');
  // Projecting courses of stone, slit windows and buttresses
  for (let i = 0; i < (w * (base - y)) / 50; i++) {
    box(between(l, r - 4), between(y, base), between(1, 5), between(1, 3), rand() < 0.5 ? '#919feb' : '#040519', rand() * 0.16);
  }
  for (const yy of [y + 8, y + 13, base - 14]) {
    box(l - 2, yy, w + 4, 4, '#0b0c1e');
    box(x, yy, w * 0.55, 1.3, '#9b9be0');
  }
  for (const u of [l, l + w * 0.21, r - w * 0.23, r - 2]) {
    box(u, y + 15, 3.8, base - y - 15, '#0a0d26');
    box(u + 3, y + 15, 1, base - y - 15, '#5666a4');
  }
  for (let j = y + 26; j < base - 9; j += between(20, 35))
    for (let k = 0; k < 3; k++) {
      const u = x + (k - 1) * w * 0.25,
        ww = Math.min(5, w / 9);
      box(u - ww * 0.8, j - 4, ww * 1.6, 15, '#05071c');
      if (lit && rand() < 0.58) light(u, j, ww, between(6, 12));
    }
  if (roof > 0) {
    path(`M${l - 5} ${y + 4}Q${l + 6} ${y - roof * 0.24} ${x} ${tip}Q${r - 6} ${y - roof * 0.24} ${r + 5} ${y + 4}Z`, '#090d29');
    path(`M${x} ${tip}Q${r - 6} ${y - roof * 0.24} ${r + 5} ${y + 4}L${x + w * 0.11} ${y - 1}Z`, '#364c92');
    path(`M${x} ${tip}L${r - 5} ${y - 2}L${r} ${y}Z`, '#7798f6', 0.66);
    box(x - 1, tip - 15, 2, 22, '#171735');
    if (roof > 80) path(`M${x} ${tip - 14}q-15 -6 -37 6q14 -3 37 4Z`, '#762d66');
  } else {
    box(l - 4, y, w + 8, 7, '#151931');
    for (let i = l - 4; i < r + 1; i += 9) box(i, y - 7, 5, 10, '#10142d');
  }
}
// An aqueduct with the centre span broken away
for (const x of [235, 293, 351, 409, 467, 731, 789, 847, 905, 963, 1021]) {
  const y = 665 + Math.abs(x - 630) * 0.018;
  path(`M${x} ${y}h59v110h-8v-54q0 -22 -21 -33q-22 11 -22 33v54h-8Z`, '#111937');
  box(x, y, 59, 3, '#545990');
  box(x - 3, y - 9, 7, 118, '#11132c');
  if (rand() < 0.7) light(x, y - 6, 3, 6);
}
tower(70, 404, 58, 598, 90);
tower(109, 352, 34, 548, 140);
tower(229, 382, 47, 572, 88);
tower(274, 435, 30, 554, 129);
tower(174, 292, 61, 536, 151);
tower(143, 344, 23, 479, 77);
tower(205, 334, 20, 472, 85);
tower(171, 422, 104, 559, 0);
tower(85, 447, 52, 589, 116);
tower(257, 462, 55, 572, 0);
tower(315, 511, 36, 612, 82);
tower(190, 448, 39, 573, 96);
tower(751, 615, 23, 679, 0, false);
tower(814, 585, 32, 685, 65);
tower(1161, 505, 43, 663, 0);
tower(1202, 459, 28, 655, 98);

function bluff(left: number, right: number, top: (x: number) => number) {
  for (let x = left; x < right; x += between(5, 14)) {
    const y = top(x) + between(-12, 10),
      s = between(7, 22);
    path(`M${x - s} ${y + 7}l${s} -9l${s} 6L${x + s + 10} 800H${x - s - 10}Z`, '#090e25');
    for (let i = 0; i < 10; i++) {
      const u = x + between(-s, s),
        v = between(y, 760),
        w = between(2, s);
      path(`M${u} ${v}l${w} -7l${-w * 0.7} ${between(12, 86)}Z`, '#424e89', rand() * 0.68);
    }
    if (x > 895 || x < 77 || (x > 305 && x < 404)) pine(x, y + 24, between(32, 150), '#090f27');
  }
}
bluff(0, 395, (x) => 515 + Math.pow(Math.abs(x - 151) / 243, 2.1) * 210 + Math.sin(x / 34) * 13);
bluff(892, 1280, (x) => 700 - (x - 892) * 0.51 + Math.sin(x / 31) * 19);
for (let i = 0; i < 140; i++) {
  const x = rand() < 0.5 ? between(0, 420) : between(858, 1280);
  pine(x, between(748, 796), (between(27, 156) * Math.abs(x - 640)) / 540, rand() < 0.6 ? '#090e24' : '#05071a');
}
// Two pale silver falls. Water and mist move separately in the shader.
for (const [x, y, w] of [
  [311, 621, 29],
  [1064, 578, 61],
  [1133, 577, 17],
]) {
  for (let i = 0; i < w; i++) {
    const u = x + i,
      yy = y + Math.sin(i * 0.13) * 2 + rand() * 5;
    path(`M${u} ${yy}q6 18 ${between(-7, 7)} ${764 - yy}h5L${u + 3} ${yy}Z`, '#8dc6ff', between(0.12, 0.44));
  }
}
const svg = `<svg width="${width}" height="${height}" xmlns="http://www.w3.org/2000/svg"><defs>
<linearGradient id="stone"><stop stop-color="#0b0d27"/><stop offset="0.55" stop-color="#171c3a"/><stop offset="0.87" stop-color="#424f81"/><stop offset="1" stop-color="#20244b"/></linearGradient>
</defs>${layers.join('')}</svg>`;
await sharp(Buffer.from(svg))
  .webp({ quality: 90, alphaQuality: 80 })
  .toFile(new URL('../src/shore.webp', import.meta.url).pathname);

// A seamless octave texture. The same stone grain gives the moon its craters and the mist its curls.
const size = 256;
const grain = new Float32Array(size * size);
for (let f = 4; f <= size; f *= 2) {
  const values = Float32Array.from({ length: f * f }, () => rand() - 0.5);
  const at = (x: number, y: number) => values[(x % f) + (y % f) * f];
  const fade = (x: number) => x * x * (3 - 2 * x);
  for (let i = 0; i < grain.length; i++) {
    const x = ((i % size) * f) / size,
      y = (Math.floor(i / size) * f) / size;
    const a = Math.floor(x),
      b = Math.floor(y),
      s = fade(x - a),
      t = fade(y - b);
    grain[i] += ((at(a, b) * (1 - s) + at(a + 1, b) * s) * (1 - t) + (at(a, b + 1) * (1 - s) + at(a + 1, b + 1) * s) * t) * Math.pow(4 / f, 0.64);
  }
}
const data = Buffer.from(grain.map((n) => Math.max(0, Math.min(255, 128 + n * 169))));
await sharp(data, { raw: { width: size, height: size, channels: 1 } })
  .webp({ quality: 79 })
  .toFile(new URL('../src/mist.webp', import.meta.url).pathname);
