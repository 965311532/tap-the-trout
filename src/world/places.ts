// The castle, from the lake to where she fell. Each place is one piece of masonry, a sky, and one round thing for the count.
import { CylinderGeometry, Shape } from 'three';
import { Kit } from './kit';
import { FLOOR } from './matter';
import type { Disc } from './sky';

const DARK = '~#4a4b6b';
const STONE = '~#6a6a8c';
const PALE = '~#8f8eae';
const ROOF = '#1d2340';
const WARM = '!#ffb04a';

export interface Place {
  disc: Disc;
  /** Colour of what shines there, of the count on it, and of the sky. */
  shine: string;
  ink: string;
  high: string;
  fog: string;
  deep: string;
  /** Moonlight, from where; light from above and below. */
  moon: [colour: string, x: number, y: number, z: number];
  above: string;
  below: string;
  /** How thick the air is, and the mist on the water; stars and clouds. */
  thick: [number, number];
  night: [number, number];
  /** A fire of its own. */
  fire?: [colour: string, x: number, y: number, z: number, far: number];
  build: (kit: Kit) => void;
}

/** A round tower with a pointed roof: `high` above the water to the eaves. */
function tower(kit: Kit, x: number, z: number, r: number, high: number, roof: number, windows: number[] = [], lean = 0, stone = STONE) {
  const at = (y: number, out = 0): [number, number, number] => [x - Math.sin(lean) * y + out, FLOOR - 1 + Math.cos(lean) * y, z];
  const turn: [number, number, number] = [0, 0, lean];
  kit.tube(stone, r, r * 1.08, high + 1, at(0), 14, turn);
  kit.tube(stone, r * 1.24, r, r * 0.5, at(high + 1), 14, turn).tube(stone, r * 1.24, r * 1.24, r * 0.35, at(high + 1 + r * 0.5), 14, turn);
  if (roof) kit.cone(ROOF, r * 1.34, roof, at(high + 1 + r * 0.85), 14, turn).tube('#8d6a33', 0.03, 0.05, r * 0.9, at(high + 0.9 + r * 0.85 + roof), 5, turn);
  else for (let i = 0; i < 7; i++) kit.box(stone, r * 0.42, r * 0.5, r * 0.3, [x + Math.cos(i * 0.9) * r * 1.1, FLOOR + high + r * 0.84, z + Math.sin(i * 0.9) * r * 1.1], [0, -i * 0.9 + Math.PI / 2, 0]);
  for (const y of windows) kit.box(WARM, r * 0.24, r * 0.62, 0.2, [x + r * 0.2, FLOOR + y, z + r * 1.0]).cone(WARM, r * 0.17, r * 0.3, [x + r * 0.2, FLOOR + y + r * 0.62, z + r * 1.0], 4, [0, Math.PI / 4, 0]);
}
const peaks = (points: [number, number][]) => {
  const s = new Shape();
  s.moveTo(points[0]![0], -6);
  for (const [x, y] of points) s.lineTo(x, y);
  s.lineTo(points.at(-1)![0], -6);
  return s;
};
/** A pointed window. */
function lancet(half: number, high: number) {
  const s = new Shape();
  s.moveTo(-half, 0).lineTo(half, 0).lineTo(half, high * 0.68).quadraticCurveTo(half, high * 0.9, 0, high).quadraticCurveTo(-half, high * 0.9, -half, high * 0.68).lineTo(-half, 0);
  return s;
}
function mountains(kit: Kit) {
  kit.cut('#1a2148', peaks([[-60, 7], [-44, 15], [-37, 10], [-27, 19], [-20, 11], [-12, 7], [-4, 4], [4, 3.5], [11, 8], [18, 13], [24, 9], [33, 21], [41, 12], [60, 16]]), 1, [0, FLOOR, -66]);
}
/** The castle itself: the same towers, more or less under water. */
function castle(kit: Kit, up: number) {
  tower(kit, -6.4, -19, 1.5, 7.5 + up, 5.2, [5.8 + up, 1.6 + up], up ? 0 : 0.035);
  tower(kit, -9.6, -27, 2.1, 12 + up, 7, [9.5 + up], 0);
  tower(kit, 7.3, -22, 1.7, 4.2 + up, 5.6, [2.4 + up], up ? 0 : -0.05);
  tower(kit, 11.5, -30, 2.3, 10.5 + up, 0, [8 + up]);
  tower(kit, -3.6, -36, 1.3, -0.4 + up, 4.4, [], up ? 0 : 0.09);
  tower(kit, 4.6, -38, 1.5, 1.2 + up, 5, [], 0);
}
/** Columns with an arch over them, seen from between them. */
function bay(kit: Kit, z: number, x: number, r: number, spring: number, tip: number, stone = STONE) {
  for (const s of [-1, 1]) {
    kit.tube(stone, r, r, spring + 1, [s * x, FLOOR - 1, z], 10).tube(PALE, r * 1.5, r, r * 0.8, [s * x, FLOOR + spring, z], 10).tube(stone, r * 1.35, r * 1.5, r * 0.9, [s * x, FLOOR - 0.2, z], 10);
  }
  kit.arch(stone, x + 9, tip + 9 - spring, x - r * 0.4, 0.6, tip - spring, r * 1.3, [0, FLOOR + spring + r * 0.8, z - r * 0.65]);
}
/** A candle on a wall. */
const candle = (kit: Kit, x: number, y: number, z: number) => kit.tube('#e8dcc0', 0.07, 0.08, 0.5, [x, y, z], 7).ball('!#ffc062', 0.13, [x, y + 0.64, z], [0.7, 1.5, 0.7]).box('#2a2022', 0.4, 0.06, 0.3, [x, y - 0.05, z]);

/** A suit of armour with nobody in it. */
function armour(kit: Kit, x: number, z: number, k: number, steel: string, trim: string, turn: number, head = true) {
  const at = (a: number, y: number, c: number): [number, number, number] => [x + (a * Math.cos(turn) + c * Math.sin(turn)) * k, FLOOR + y * k, z + (-a * Math.sin(turn) + c * Math.cos(turn)) * k];
  const t: [number, number, number] = [0, turn, 0];
  kit.box(DARK, 2.2 * k, 1.5 * k, 1.8 * k, at(0, -0.2, 0), t);
  for (const s of [-1, 1]) {
    kit.tube(steel, 0.22 * k, 0.17 * k, 1.5 * k, at(s * 0.3, 1.5, 0), 9).ball(trim, 0.24 * k, at(s * 0.3, 2.2, 0.06)).ball(steel, 0.28 * k, at(s * 0.3, 1.45, 0.16), [0.8, 0.5, 1.4]);
    kit.ball(trim, 0.38 * k, at(s * 0.74, 4.2, 0), [1, 0.85, 1]).tube(steel, 0.18 * k, 0.15 * k, 1.5 * k, at(s * 0.84, 2.75, 0.1), 9);
  }
  kit.tube(steel, 0.62 * k, 0.42 * k, 1.35 * k, at(0, 3.05, 0), 12).tube(trim, 0.5 * k, 0.66 * k, 0.5 * k, at(0, 2.6, 0), 12).tube(trim, 0.3 * k, 0.56 * k, 0.28 * k, at(0, 4.4, 0), 12);
  if (head) kit.ball(steel, 0.42 * k, at(0, 5.02, 0), [0.92, 1.12, 1]).box('#05050a', 0.56 * k, 0.09 * k, 0.1 * k, at(0, 5.04, 0.38), t);
}

export const PLACES: readonly Place[] = [
  // 0. The lake.
  {
    disc: 'moon',
    shine: '#cfd8ff',
    ink: '#262b62',
    high: '#0b0e33',
    fog: '#27326e',
    deep: '#060a22',
    moon: ['#8f9cff', -0.35, 0.6, 0.5],
    above: '#38417f',
    below: '#141a3f',
    thick: [0.014, 0.75],
    night: [1, 0.8],
    build(kit) {
      mountains(kit);
      castle(kit, 0);
    },
  },
  // 1. The bell tower. Through its arch, the rest of the castle under the water's own night.
  {
    disc: 'bell',
    shine: '#9cc0ff',
    ink: '#ffe2a0',
    high: '#101c50',
    fog: '#3a62a8',
    deep: '#050c22',
    moon: ['#c4b48e', 0.25, 0.35, 0.8],
    above: '#2c3566',
    below: '#0e1230',
    thick: [0.018, 0.75],
    night: [0.6, 0.9],
    build(kit) {
      mountains(kit);
      bay(kit, -7, 5.5, 0.85, 8, 15, DARK);
      bay(kit, -12, 6.4, 0.7, 8.5, 16);
      kit.box('#2b2019', 16, 0.5, 0.6, [0, 15.4, -9]);
      // Across the water: the dining hall, and somebody has lit a candle in it.
      const gable = new Shape();
      gable.moveTo(-4.9, 0).lineTo(0, 6.5).lineTo(4.9, 0).lineTo(-4.9, 0);
      kit.box(STONE, 8.6, 9.5, 5, [5.4, FLOOR - 1, -31]).cut(ROOF, gable, 5.6, [5.4, FLOOR + 8.4, -33.8]);
      for (const x of [3, 5.4, 7.8]) kit.cut('?#ffb04a', lancet(0.72, 4.2), 0.1, [x, FLOOR + 0.7, -28.5]);
      tower(kit, -6.8, -28, 1.6, 9, 5, []);
      tower(kit, -2.2, -40, 1.5, 5, 5, []);
    },
  },
  // 2. The dining hall.
  {
    disc: 'rose',
    shine: '#ffb964',
    ink: '#2a0f0a',
    high: '#120c1f',
    fog: '#2b1d33',
    deep: '#0a0711',
    moon: ['#c98d62', 0.1, 0.35, -0.9],
    above: '#3c3350',
    below: '#1f1524',
    thick: [0.012, 0.4],
    night: [0, 0],
    fire: ['#ff9a3c', 0, 2.6, -16, 17],
    build(kit) {
      for (const [i, z] of [-7, -13, -19, -25].entries()) {
        bay(kit, z, 6, 0.62, 11, 19, i % 2 ? STONE : DARK);
        // His colours, between the columns.
        if (i === 3) continue;
        for (const s of [-1, 1]) {
          const x = s * 5.15;
          kit.box('#ff7d1f', 1.25, 5.6, 0.06, [x, FLOOR + 5.2, z + 0.95]).cone('#ff7d1f', 0.88, 0.8, [x, FLOOR + 5.2, z + 0.97], 4, [Math.PI, Math.PI / 4, 0]);
          // Striped, as she is by now.
          for (let k = 0; k < 6; k++) kit.box('#0d0a0f', 1.27, 0.24 + 0.1 * (k % 2), 0.1, [x, FLOOR + 5.5 + k * 0.88, z + 0.95], [0, 0, (k % 2 ? 0.12 : -0.1) * s]);
          kit.box('#8d6a33', 1.6, 0.1, 0.12, [x, FLOOR + 10.8, z + 0.95]);
          candle(kit, s * 4.9, FLOOR + 3.6, z + 0.8);
        }
      }
      kit.box(DARK, 40, 40, 1, [0, FLOOR - 1, -33]);
      for (const s of [-1, 1]) kit.box(DARK, 1, 30, 30, [s * 10, FLOOR - 1, -18]);
      // The table, laid for two: a plate at his chair, a large dish at the other.
      const [y, z] = [FLOOR + 2.2, -18];
      kit.box(PALE, 12, 0.5, 6, [0, FLOOR - 0.3, z]).box('#5a3620', 8.4, 0.22, 2.4, [0, y, z]).box('#d9cdb6', 8.5, 0.5, 2.5, [0, y - 0.24, z]);
      for (const x of [-3.5, 3.5]) kit.box('#341f13', 0.35, 2.3, 1.6, [x, FLOOR, z]);
      for (const x of [-2.5, 2.5]) {
        kit.box('#a32c24', 1.5, 4.3, 0.3, [x, FLOOR + 0.2, z - 1.9]).box('#e0a530', 1.75, 0.2, 0.4, [x, FLOOR + 4.5, z - 1.9]);
        for (const s of [-1, 1]) kit.cone('#e0a530', 0.2, 0.55, [x + s * 0.7, FLOOR + 4.7, z - 1.9], 6);
      }
      kit.tube('#f0ecff', 0.7, 0.5, 0.14, [-2.5, y + 0.28, z + 0.4], 14).tube('#c9d2e8', 1.25, 0.9, 0.18, [2.5, y + 0.28, z + 0.3], 16);
      for (const x of [-0.7, 0.7]) kit.tube('#e0a530', 0.06, 0.16, 0.8, [x, y + 0.26, z], 7).tube('#f4ead0', 0.1, 0.1, 0.6, [x, y + 1.05, z], 7).ball('!#ffc062', 0.16, [x, y + 1.85, z], [0.8, 1.6, 0.8]);
    },
  },
  // 3. The armoury.
  {
    disc: 'shield',
    shine: '#7f93c9',
    ink: '#ffc46b',
    high: '#0b0f1c',
    fog: '#1b2740',
    deep: '#060a14',
    moon: ['#93aee0', 0.5, 0.6, 0.6],
    above: '#344160',
    below: '#161a2c',
    thick: [0.02, 0.5],
    night: [0, 0],
    fire: ['#ff8a35', 4.6, 2.6, -9.5, 15],
    build(kit) {
      for (const z of [-9, -16, -23]) bay(kit, z, 6.9, 1.05, 9.5, 14, z === -16 ? DARK : STONE);
      kit.box(DARK, 40, 40, 1, [0, FLOOR - 1, -30]);
      for (const s of [-1, 1]) kit.box(DARK, 1, 30, 30, [s * 11, FLOOR - 1, -16]);
      // The others stand back. His is the one with the gold, and with nothing on top.
      armour(kit, -5.3, -17.5, 1.15, '#7f8aa6', '#a4b0c9', 0.35);
      armour(kit, 5.3, -17.5, 1.15, '#7f8aa6', '#a4b0c9', -0.35);
      armour(kit, 4.6, -24, 1.15, '#7f8aa6', '#a4b0c9', -0.3);
      armour(kit, -4.6, -24, 1.15, '#7f8aa6', '#a4b0c9', 0.3);
      armour(kit, -4.25, -9.5, 1.3, '#9aa3bb', '#d99a3a', 0.35, false);
      kit.tube('#2a2022', 0.5, 0.16, 0.5, [4.6, FLOOR + 3.4, -9.5], 9).tube('#2a2022', 0.08, 0.08, 4.4, [4.6, FLOOR - 1, -9.5], 6).ball('!#ff8a2a', 0.42, [4.6, FLOOR + 4.15, -9.5], [0.9, 1.4, 0.9]).ball('!#ffd27a', 0.22, [4.6, FLOOR + 4.1, -9.3], [0.9, 1.5, 0.9]);
      for (let i = 0; i < 4; i++) kit.tube('#4a3526', 0.06, 0.06, 7, [-7.9 + i * 0.5, FLOOR, -14.5], 5, [0, 0, -0.05]).cone('#a4b0c9', 0.16, 0.9, [-7.55 + i * 0.5, FLOOR + 7, -14.5], 4);
    },
  },
  // 4. The bottom, where she fell through.
  {
    disc: 'well',
    shine: '#a9e0e6',
    ink: '#0c3540',
    high: '#06141d',
    fog: '#0f3440',
    deep: '#030c12',
    moon: ['#8fd6dc', 0.05, 0.95, 0.25],
    above: '#22505c',
    below: '#0c1a22',
    thick: [0.022, 0.6],
    night: [0, 0.35],
    fire: ['#ff6a2a', 0, -1.2, -12, 12],
    build(kit) {
      // The walls of the hole, the rocks at its rim, and what she brought down with her.
      for (let i = 0; i < 15; i++) {
        const a = -0.22 + (i / 14) * (Math.PI + 0.44);
        const r = 11.5 + 2.2 * Math.sin(i * 5.1);
        // Low in the middle, where the light comes down.
        const high = 3.5 + 2 * Math.abs(Math.sin(i * 2.3)) + 24 * Math.cos(a) ** 2;
        kit.add(rock(2.6 + Math.sin(i * 3.7) * 0.6, high, i), '#39505f', [Math.cos(a) * r, FLOOR - 2, -9 - Math.sin(a) * r], [0.06 * Math.sin(i), i, 0.07 * Math.cos(i * 1.7)]);
      }
      for (let i = 0; i < 9; i++) {
        const a = (i / 8) * Math.PI;
        kit.add(rock(0.9 + 0.4 * Math.sin(i * 7), 1.3 + 1.1 * Math.abs(Math.sin(i * 4)), i + 20), '#2a3a46', [Math.cos(a) * 5.6, FLOOR - 0.6, -10.5 - Math.sin(a) * 4.6], [0.3 * Math.sin(i * 2), i, 0.5 * Math.cos(a)]);
        kit.ball('!#ff5a1c', 0.16, [Math.cos(a + 0.2) * 4.5, FLOOR + 0.02, -10.5 - Math.sin(a + 0.2) * 3.4], [1.8, 0.35, 1]);
      }
      kit.tube(STONE, 1.5, 1.5, 9, [-11.6, FLOOR - 0.6, -15.5], 12, [0, 0, -1.12]).cone(ROOF, 1.9, 4.6, [-3.50, FLOOR + 3.32, -15.5], 12, [0, 0, -1.12]);
      kit.tube(PALE, 0.7, 0.7, 5.5, [6.4, FLOOR - 1, -11.5], 10, [0, 0, 0.32]);
    },
  },
  // 5. Dawn. The castle has come up.
  {
    disc: 'sun',
    shine: '#ffcf8a',
    ink: '#7a2410',
    high: '#1f2160',
    fog: '#b5566c',
    deep: '#140f2c',
    moon: ['#ffb07c', -0.5, 0.4, 0.3],
    above: '#4f4682',
    below: '#301f3e',
    thick: [0.0085, 0.34],
    night: [0.25, 1],
    build(kit) {
      mountains(kit);
      castle(kit, 7.5);
      // The way in, with the water running off it.
      kit.arch(STONE, 9, 7.2, 1.5, 3, 5.4, 1.4, [0, FLOOR, -27.5]);
      for (let i = 0; i < 12; i++) kit.box(STONE, 1, 0.8, 1, [-8.5 + i * 1.55, FLOOR + 7.2, -26.8]);
      for (let i = 0; i < 6; i++) kit.box(PALE, 4.6 - i * 0.2, 0.42, 1, [0, FLOOR - 0.2 + i * 0.36, -20.5 - i]);
      for (const s of [-1, 1]) for (let k = 0; k < 5; k++) kit.box(k % 2 ? '#0d0a0f' : '#d9651a', 1.3, 0.75, 0.08, [s * 3.6, FLOOR + 2.4 + k * 0.75, -26]);
    },
  },
];

/** Something broken: a column of stone with no straight side. */
function rock(r: number, high: number, seed: number) {
  const g = new CylinderGeometry(r * 0.45, r, high, 7, 4).translate(0, high / 2, 0);
  const p = g.getAttribute('position');
  for (let i = 0; i < p.count; i++) {
    const [x, y, z] = [p.getX(i), p.getY(i), p.getZ(i)];
    const k = 1 + 0.28 * Math.sin(x * 2.1 + seed * 3 + y * 0.9) * Math.cos(z * 1.9 + seed + y * 0.7);
    p.setXYZ(i, x * k, y + (y > high * 0.9 ? 0.16 * high * Math.sin(x * 3 + seed) : 0), z * k);
  }
  const flat = g.toNonIndexed();
  flat.computeVertexNormals();
  return flat;
}
