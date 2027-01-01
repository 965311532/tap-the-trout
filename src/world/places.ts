// The seven places, in the order she is slapped through them. A place is a street that repeats, a floor, a sky, a piece of
// music, somebody who works there, and a last act: the thing at the end of the street that throws her into the next one.
import { Group, Mesh, Shape, Vector2, type IUniform } from 'three';
import { Kit } from './kit';
import { FLOOR, solid, type Floor, type Sky } from './matter';
import { clerk, type Look } from './people';
import { PAINT } from '../paint';
import type { Tune } from '../tune';

/** One repeat of a street. */
export const BLOCK = 12;

/** What the last act may do to everything else. `t` runs from 0 to 1, `near` from 0 (on the horizon) to 1 (here). */
export type Act = { mesh: Group; approach: (near: number, time: number) => void; /** `from`: how far away it was when it began. */ play: (t: number, from: number) => void; /** When it hits, 0…1. */ hit: number; noise: string };
export type Place = {
  floor: Floor;
  sky: Sky;
  light: [colour: string, power: number, shade: string, fill: number];
  /** The count; her words; the words of whoever works there. */
  ink: [count: string, trout: string, local: string];
  tune: Tune;
  local: Look;
  street: (kit: Kit) => Kit;
  act: (piece: (kit: Kit) => Mesh) => Act;
};

const TAU = Math.PI * 2;
const mix = (a: number, b: number, k: number) => a + (b - a) * k;
const ease = (a: number, b: number, t: number) => {
  const k = Math.max(0, Math.min(1, (t - a) / (b - a)));
  return k * k * (3 - 2 * k);
};
const group = (...meshes: (Mesh | Group)[]) => {
  const g = new Group();
  g.add(...meshes);
  return g;
};

// ---- Piazza ----------------------------------------------------------------------------------------------------------
const piazza: Place = {
  floor: { a: PAINT[0]!.floor, b: '#b8690f', kind: 0 },
  sky: PAINT[0]!.sky,
  light: ['#fff0cf', 3.1, '#8a6fc0', 1.25],
  ink: ['#d2231a', '#fff6e4', '#ffd0e0'],
  tune: 'barber',
  local: { coat: '#2b2f77', legs: '#15163a', hat: 'vigile' },
  street(kit) {
    kit.arcade('#f6ead2', '#2a1236', -5.2, -12, 12, 8.4, 3);
    kit.box('#d9c7a0', 1.5, 0.5, 12, [-5.7, 8.4, -6]);
    for (let i = 0; i < 4; i++) kit.box('#1d5c52', 0.12, 1.5, 0.9, [-5.1, 6.1, -1.5 - i * 3]);
    kit.arcade('#cf3f22', '#1e0d2a', 5.6, -12, 12, 6.4, 2, 0.7);
    kit.box('#8f2413', 1.6, 0.4, 12, [6.1, 6.4, -6]);
    // Things somebody left in the middle of the afternoon.
    kit.box('#f6ead2', 1.3, 1.1, 1.3, [4, 0, -3.4]).ball('#d2231a', 0.6, [4, 1.7, -3.4]);
    kit.cone('#1d5c52', 0.75, 2.4, [-3.9, 0.35, -9.2], 4, [0, 0.6, 0]).box('#f6ead2', 1, 0.35, 1, [-3.9, 0, -9.2]);
    return kit.tube('#2a1236', 0.07, 0.07, 3.4, [4.3, 0, -9]).ball('#fff7d8', 0.34, [4.3, 3.6, -9]);
  },
  act(piece) {
    // The bell tower has been looking down the street all along. It bows.
    const kit = new Kit().box('#b9371d', 3, 15, 3, [0, 0, 0]).box('#f6ead2', 3.5, 0.6, 3.5, [0, 11, 0]).box('#f6ead2', 3.5, 0.5, 3.5, [0, 15, 0]).cone('#0b5f5a', 2.3, 3, [0, 15.5, 0], 4, [0, TAU / 8, 0]);
    for (const x of [-0.75, 0.75]) kit.box('#1e0d2a', 0.8, 2, 0.2, [x, 12.2, 1.46]);
    kit.tube('#fffdf0', 1.15, 1.15, 0.3, [0, 9, 1.4], 28, [Math.PI / 2, 0, 0]);
    kit.box('#1e0d2a', 0.14, 0.95, 0.1, [0, 9, 1.72]).box('#1e0d2a', 0.14, 0.7, 0.1, [0, 9, 1.72], [0, 0, -1.2]);
    kit.ball('#d9a520', 0.55, [0, 12.6, 0.9]);
    const mesh = group(piece(kit));
    return {
      mesh,
      hit: 0.52,
      noise: 'DONG',
      approach: (near, time) => mesh.rotation.set(0.05 * near * (1 + Math.sin(time * 2)), 0, 0.03 * Math.sin(time * 1.3) * near),
      play: (t) => mesh.rotation.set(1.62 * ease(0.06, 0.52, t) ** 2.2 - 0.12 * Math.sin(ease(0.52, 0.8, t) * Math.PI), 0, 0),
    };
  },
};

// ---- Bar -------------------------------------------------------------------------------------------------------------
const cup = (kit: Kit, x: number, z: number, paint: string, size = 1) =>
  kit
    .tube('#fffaf0', 2 * size, 1.5 * size, 0.25 * size, [x, 0, z], 24)
    .tube(paint, 1.35 * size, 0.85 * size, 1.7 * size, [x, 0.25 * size, z], 24)
    .tube('#3a1608', 1.2 * size, 1.2 * size, 0.05, [x, 1.93 * size, z], 24)
    .hoop(paint, 0.55 * size, 0.16 * size, [x + (x > 0 ? -1.35 : 1.35) * size, 1.1 * size, z]);
const bar: Place = {
  floor: { a: PAINT[1]!.floor, b: '#16131c', kind: 1 },
  sky: PAINT[1]!.sky,
  light: ['#fff3e0', 3.0, '#ff8f7a', 1.5],
  ink: ['#fff4de', '#fff4de', '#ffd23f'],
  tune: 'donna',
  local: { coat: '#fffaf0', legs: '#16131c', hat: 'barista' },
  street(kit) {
    // The counter on one side, as high as a house; the breakfast on the other.
    kit.box('#1f6f5c', 2.4, 4.6, 12, [-6.6, 0, -6]).box('#e9c8a0', 3.2, 0.45, 12, [-6.5, 4.6, -6]);
    for (let i = 0; i < 6; i++) kit.box('#175443', 0.1, 3.4, 0.4, [-5.38, 0.5, -1 - i * 2]);
    for (let i = 0; i < 4; i++) kit.tube(['#d2231a', '#e8a11c', '#174f9c', '#2f8f46'][i]!, 0.3, 0.42, 2, [-6.3, 5.05, -1.6 - i * 3], 12).tube('#fffaf0', 0.14, 0.2, 0.9, [-6.3, 7.05, -1.6 - i * 3], 10);
    cup(kit, 5.6, -3, '#fffaf0');
    cup(kit, 6, -9, '#e8a11c', 1.15);
    for (const [x, y, z, a] of [[3.9, 0, -6.2, 0.2], [4.4, 0, -7.1, 0.7], [4.1, 0.75, -6.6, 1.1]] as const) kit.box('#ffffff', 0.75, 0.75, 0.75, [x, y, z], [0, a, 0]);
    // A spoon, stuck in the floor like a lamp post.
    return kit.tube('#c9d2d8', 0.09, 0.09, 5, [-4.3, 0, -10.6], 8, [0, 0, 0.08]).ball('#c9d2d8', 0.62, [-4.75, 5.6, -10.6], [1, 1.45, 0.35]);
  },
  act(piece) {
    const pot = new Kit().tube('#aeb9c0', 1.5, 2.3, 4, [0, 0, 0], 8).tube('#8d989f', 1.62, 1.62, 0.6, [0, 4, 0], 8).tube('#c6d0d6', 2.3, 1.5, 4, [0, 4.6, 0], 8).cone('#aeb9c0', 0.9, 1.4, [0, 7.4, 1.9], 3, [0.9, 0, 0]);
    pot.box('#16131c', 0.5, 0.5, 2, [0, 8, -2.6]).box('#16131c', 0.5, 3.6, 0.5, [0, 4.8, -3.4]);
    // A face, for who looks.
    for (const x of [-0.6, 0.6]) pot.ball('#fffaf0', 0.42, [x, 6.9, 1.8]).ball('#16131c', 0.2, [x, 6.9, 2.18]);
    const lid = piece(new Kit().cone('#c6d0d6', 2.35, 1.3, [0, 0, 0], 8).ball('#16131c', 0.42, [0, 1.5, 0]));
    lid.position.y = 8.6;
    const mesh = group(piece(pot), lid);
    return {
      mesh,
      hit: 0.5,
      noise: 'PFFFFF',
      approach(near, time) {
        mesh.scale.set(1, 1, 1);
        mesh.rotation.z = 0.03 * near * Math.sin(time * 31);
        lid.position.y = 8.6 + 0.16 * near * Math.abs(Math.sin(time * 17));
      },
      play(t) {
        const swell = ease(0, 0.46, t) * (1 - ease(0.5, 0.62, t));
        mesh.scale.set(1 + 0.3 * swell, 1 - 0.16 * swell, 1 + 0.3 * swell);
        mesh.rotation.z = 0.06 * Math.sin(t * 190) * swell;
        lid.position.y = 8.6 + 26 * ease(0.48, 1, t);
        lid.rotation.x = 5 * ease(0.48, 1, t);
      },
    };
  },
};

// ---- Office ----------------------------------------------------------------------------------------------------------
const office: Place = {
  floor: { a: PAINT[2]!.floor, b: '#6b8c5c', kind: 0 },
  sky: PAINT[2]!.sky,
  light: ['#f5ffdc', 2.7, '#8fb0a0', 1.5],
  ink: ['#e3262a', '#fff6e4', '#ffe14a'],
  tune: 'tell',
  local: { coat: '#8a7a52', legs: '#3b3a33', hat: 'timbro' },
  street(kit) {
    const drawers = (x: number, z: number, tall: number, paint: string, dark: string) => {
      kit.box(paint, 2.4, tall, 2.9, [x, 0, z]);
      const face = x + (x < 0 ? 1.2 : -1.2);
      for (let y = 0.25; y < tall - 1; y += 1.35) {
        const out = (Math.abs(Math.sin(x * 9 + z * 3 + y * 7)) > 0.82 ? 1 : 0) * 0.8;
        kit.box(dark, 0.12 + out, 1.1, 2.5, [face + (x < 0 ? out / 2 : -out / 2), y, z]);
        kit.box('#f4f1e0', 0.14, 0.24, 0.6, [face + (x < 0 ? out + 0.04 : -out - 0.04), y + 0.55, z]);
        if (out) kit.box('#ffffff', 0.6, 0.25, 2, [face + (x < 0 ? 0.35 : -0.35), y + 1.05, z]);
      }
    };
    [8.5, 11, 7.2, 12.4].forEach((tall, i) => drawers(-6, -1.5 - i * 3, tall, ['#5f7079', '#8b9a58'][i % 2]!, ['#4a5960', '#727f44'][i % 2]!));
    [10.4, 6.6, 12, 9].forEach((tall, i) => drawers(6.2, -1.5 - i * 3, tall, ['#8b9a58', '#5f7079'][i % 2]!, ['#727f44', '#4a5960'][i % 2]!));
    // Files waiting to be dealt with, and the plant that waited with them.
    for (let i = 0; i < 9; i++) kit.box(['#fffdf0', '#f0d9a0', '#e9efe0'][i % 3]!, 1.3, 0.28, 1, [4.1 + 0.16 * Math.sin(i * 4), i * 0.28, -4.4], [0, 0.35 * Math.sin(i * 7), 0]);
    kit.tube('#b9532c', 0.5, 0.36, 0.8, [-4.1, 0, -10.2], 12);
    for (let i = 0; i < 5; i++) kit.cone('#7a6a2c', 0.12, 1.5, [-4.1, 0.7, -10.2], 4, [0.9 * Math.cos(i * 1.3), 0, 0.9 * Math.sin(i * 1.3)]);
    return kit;
  },
  act(piece) {
    const stamp = new Kit().box('#c7161d', 5.2, 0.35, 2.6, [0, 0, 0]).box('#4b2412', 5.4, 1, 2.8, [0, 0.35, 0]).tube('#7a3b1c', 0.55, 1.1, 2.6, [0, 1.35, 0], 20).ball('#7a3b1c', 1.35, [0, 4.9, 0]);
    // The arm of the law: a sleeve that goes up out of sight.
    stamp.ball('#f0c3a0', 1.5, [0, 5.3, 0], [1.1, 0.8, 1]).tube('#fffdf0', 1.25, 1.25, 1, [0, 6.1, 0]).tube('#8a7a52', 1.7, 1.6, 26, [0, 7, 0]);
    const mesh = group(piece(stamp));
    return {
      mesh,
      hit: 0.5,
      noise: 'RESPINTA',
      approach: (near, time) => mesh.position.setY(7 - near + 0.35 * Math.sin(time * 2.2)),
      play(t, from) {
        mesh.position.y = 6 + 3 * Math.sin(ease(0, 0.34, t) * Math.PI * 0.5) - 9 * ease(0.38, 0.5, t) ** 2 + 12 * ease(0.66, 1, t);
        mesh.position.z = mix(from, 0.4, ease(0, 0.36, t));
      },
    };
  },
};

// ---- Beach -----------------------------------------------------------------------------------------------------------
const wedge = (kit: Kit, colours: string[], r: number, h: number, at: [number, number, number], n = 8) => {
  for (let i = 0; i < n; i++) {
    const [a, b] = [(i / n) * TAU, ((i + 1) / n) * TAU];
    const s = new Shape();
    s.moveTo(0, 0).lineTo(Math.cos(a) * r, Math.sin(a) * r).lineTo(Math.cos(b) * r, Math.sin(b) * r).lineTo(0, 0);
    // A thin slice, its middle pulled up into a tent.
    const g = new Kit().cut(colours[i % colours.length]!, s, 0.06, [0, 0, 0], [-Math.PI / 2, 0, 0]).done();
    const p = g.getAttribute('position');
    for (let k = 0; k < p.count; k++) p.setY(k, p.getY(k) + h * (1 - Math.hypot(p.getX(k), p.getZ(k)) / r));
    g.computeVertexNormals();
    g.deleteAttribute('color');
    kit.add(g, colours[i % colours.length]!, at);
  }
  return kit;
};
const beach: Place = {
  floor: { a: PAINT[3]!.floor, b: '#eda94b', kind: 2 },
  sky: PAINT[3]!.sky,
  light: ['#fff6e0', 3.4, '#ff9fc0', 1.5],
  ink: ['#0d55c9', '#c40f4c', '#0b4f8f'],
  tune: 'funiculi',
  local: { coat: '#f4c09a', legs: '#d2231a', hat: 'bagnino' },
  street(kit) {
    const pole = (x: number, z: number, colours: string[], r = 1.75) => wedge(kit.tube('#fffaf0', 0.08, 0.08, 4, [x, 0, z], 8), colours, r, 0.75, [x, 3.5, z]).ball('#fffaf0', 0.13, [x, 4.35, z]);
    const bed = (x: number, z: number, paint: string) => kit.box('#fffaf0', 1, 0.14, 2.3, [x, 0.42, z]).box(paint, 0.94, 0.1, 2.1, [x, 0.56, z]).box(paint, 0.94, 0.1, 1.1, [x, 0.6, z - 1.1], [0.9, 0, 0]);
    // An army of umbrellas, in ranks.
    for (const [i, x] of [-5.1, -8.8, 5.1, 8.8].entries()) for (const z of [-2, -6, -10]) {
      pole(x, z, [['#d2231a', '#fffaf0'], ['#0d55c9', '#fffaf0']][i >> 1]!);
      if (Math.abs(x) < 6) bed(x + (x < 0 ? 0.2 : -0.2), z + 1.4, ['#1fa7a0', '#ffd23f', '#ef3d8c'][Math.round(-z / 4) % 3]!);
    }
    return kit.ball('#1fa7a0', 0.42, [3.4, 0.4, -8]).cone('#c98a2f', 0.5, 0.7, [-3.4, 0, -4.4], 12).tube('#d2231a', 0.28, 0.2, 0.5, [-2.9, 0, -3.5], 10);
  },
  act(piece) {
    const ball = new Kit();
    const colours = ['#d2231a', '#fffaf0', '#0d55c9', '#fffaf0', '#ffd23f', '#fffaf0'];
    for (let i = 0; i < 6; i++) {
      const slice = new Kit().ball(colours[i]!, 4.2, [0, 0, 0]).done();
      // Keeps one sixth of it.
      const p = slice.getAttribute('position');
      const kept: number[] = [];
      for (let k = 0; k < p.count; k += 3) {
        const a = Math.atan2(p.getZ(k) + p.getZ(k + 1) + p.getZ(k + 2), p.getX(k) + p.getX(k + 1) + p.getX(k + 2)) / TAU + 0.5;
        if (Math.floor(a * 6) % 6 === i) kept.push(k, k + 1, k + 2);
      }
      const part = slice.clone();
      for (const name of ['position', 'normal']) {
        const from = slice.getAttribute(name);
        const to = new Float32Array(kept.length * 3);
        kept.forEach((k, j) => to.set([from.getX(k), from.getY(k), from.getZ(k)], j * 3));
        part.setAttribute(name, new (from.constructor as new (a: Float32Array, n: number) => typeof from)(to, 3));
      }
      part.deleteAttribute('color');
      ball.add(part, colours[i]!, [0, 0, 0]);
    }
    const mesh = group(piece(ball));
    const roll = mesh.children[0]!;
    roll.position.y = 4.2;
    return {
      mesh,
      hit: 0.42,
      noise: 'PALLA!',
      approach(near, time) {
        roll.rotation.set(0.5, 0.2, 0.2 * Math.sin(time * 1.4) * near);
        mesh.position.x = 0.7 * Math.sin(time * 1.4) * near;
      },
      play(t, from) {
        mesh.position.z = from + 41 * t ** 1.5;
        mesh.position.x = 0;
        roll.rotation.x = 0.5 + 7 * t * t;
        roll.position.y = 4.2 + 1.6 * Math.abs(Math.sin(t * 9)) * (1 - t);
      },
    };
  },
};

// ---- Block of flats --------------------------------------------------------------------------------------------------
const pants = (w: number) => {
  const s = new Shape();
  s.moveTo(-w, 0).lineTo(w, 0).lineTo(w * 1.05, -w * 0.85).quadraticCurveTo(w * 0.55, -w * 0.8, w * 0.32, -w * 1.5).lineTo(-w * 0.32, -w * 1.5).quadraticCurveTo(-w * 0.55, -w * 0.8, -w * 1.05, -w * 0.85).lineTo(-w, 0);
  return s;
};
const shirt = (w: number) => {
  const s = new Shape();
  s.moveTo(-w * 0.35, 0).quadraticCurveTo(0, -w * 0.5, w * 0.35, 0).lineTo(w * 1.1, -w * 0.45).lineTo(w * 0.9, -w).lineTo(w * 0.62, -w * 0.8).lineTo(w * 0.62, -w * 2.1).lineTo(-w * 0.62, -w * 2.1).lineTo(-w * 0.62, -w * 0.8).lineTo(-w * 0.9, -w).lineTo(-w * 1.1, -w * 0.45).lineTo(-w * 0.35, 0);
  return s;
};
const flats: Place = {
  floor: { a: PAINT[4]!.floor, b: '#8e2c5c', kind: 3 },
  sky: PAINT[4]!.sky,
  light: ['#fff5dc', 3.1, '#8aa0ff', 1.45],
  ink: ['#fffaf0', '#fff04a', '#ffb3d1'],
  tune: 'libiamo',
  local: { coat: '#c2185b', legs: '#3b1030', hat: 'amministratrice' },
  street(kit) {
    const tower = (x: number, z: number, tall: number, paint: string, rail: string) => {
      kit.box(paint, 3.4, tall, 5.2, [x, 0, z]);
      const s = x < 0 ? 1 : -1;
      for (let y = 2; y < tall - 1; y += 2.5) {
        kit.box('#2a1a4a', 0.1, 1.6, 1.1, [x + s * 1.71, y, z - 1.1]).box('#2a1a4a', 0.1, 1.2, 0.9, [x + s * 1.71, y + 0.4, z + 1.3]);
        kit.box('#fff6e4', 1.1, 0.16, 2.2, [x + s * 2.2, y - 0.16, z - 1.1]).box(rail, 0.1, 0.8, 2.2, [x + s * 2.7, y, z - 1.1]);
        if (Math.sin(x + y * 5 + z) > 0.1) kit.ball('#2f8f46', 0.34, [x + s * 2.4, y + 0.95, z - 0.5]).tube('#b9532c', 0.24, 0.18, 0.35, [x + s * 2.4, y + 0.5, z - 0.5], 8);
        if (Math.sin(x * 3 + y * 3) > 0.35) kit.box('#dfe6ea', 0.5, 0.7, 1, [x + s * 1.9, y + 0.1, z + 1.3]);
      }
      kit.tube('#fff6e4', 0.7, 0.2, 0.25, [x, tall + 0.6, z], 14, [0.9, 0, s * 0.5]);
    };
    tower(-7, -3, 13, '#ff8a1f', '#1fa7a0');
    tower(-7, -9, 9.5, '#ffd23f', '#d2231a');
    tower(7, -3, 10.5, '#35c4a2', '#ffd23f');
    tower(7, -9, 15, '#f05a6e', '#1233c4');
    // The washing, across the street.
    const line = (y: number, z: number, all: [number, string, 'shirt' | 'pants'][]) => {
      kit.add(new Kit().tube('#2a1a4a', 0.03, 0.03, 10.6, [0, -5.3, 0], 5).done(), '#2a1a4a', [0, y, z], [0, 0, Math.PI / 2]);
      for (const [x, paint, what] of all) kit.cut(paint, what === 'shirt' ? shirt(0.75) : pants(0.7), 0.05, [x, y, z], [0.05, 0, 0]);
    };
    line(10.6, -8.5, [[-3.6, '#ffe14a', 'shirt'], [-1.8, '#fffaf0', 'pants'], [0.2, '#ef3d8c', 'shirt'], [2, '#1233c4', 'pants'], [3.9, '#d2231a', 'shirt']]);
    return kit;
  },
  act(piece) {
    // The pants of the third floor.
    const big = new Kit().cut('#fffaf0', pants(3.6), 0.25, [0, 0, 0]).box('#ffd0dc', 7.3, 0.55, 0.4, [0, -0.5, -0.06]);
    for (let i = 0; i < 9; i++) big.ball('#ef3d8c', 0.3, [-2.4 + (i % 5) * 1.2, -1.35 - Math.floor(i / 5) * 1.1 - (i % 2) * 0.25, 0.25], [1, 1, 0.3]);
    for (const x of [-2.9, 2.9]) big.box('#c98a2f', 0.2, 1, 0.3, [x, -0.45, 0]);
    const mesh = group(piece(big));
    const cloth = mesh.children[0]!;
    return {
      mesh,
      hit: 0.56,
      noise: 'SCIAFF',
      approach(near, time) {
        cloth.position.y = 9.6;
        cloth.rotation.set(0.12 * Math.sin(time * 2.1), 0, 0.05 * Math.sin(time * 1.3) * (1 + near));
      },
      play(t, from) {
        // Off the line, and over your face.
        mesh.position.z = mix(from, 7.4, ease(0.05, 0.56, t));
        cloth.position.y = 9.6 - 3.2 * ease(0.08, 0.5, t) - 16 * ease(0.64, 1, t) ** 2;
        cloth.rotation.set(0.5 * Math.sin(t * 16) * (1 - t), 0, 0.5 * Math.sin(t * 11) * (1 - ease(0.3, 0.56, t)));
      },
    };
  },
};

// ---- Festival --------------------------------------------------------------------------------------------------------
const festival: Place = {
  floor: { a: PAINT[5]!.floor, b: '#ffcf33', kind: 4 },
  sky: PAINT[5]!.sky,
  light: ['#ffe9f4', 3.2, '#a04ae0', 1.7],
  ink: ['#ffcf33', '#fff6e4', '#5ff0e0'],
  tune: 'nessun',
  local: { coat: '#101014', legs: '#101014', hat: 'presentatore' },
  street(kit) {
    // Steps nobody comes down without falling, and boxes full of people clapping.
    for (const s of [-1, 1]) {
      for (let i = 0; i < 6; i++) kit.box(i % 2 ? '#ffcf33' : '#e0108a', 1, 0.5 + i * 0.55, 12, [s * (4.9 + i), 0, -6]);
      for (let k = 0; k < 4; k++) {
        const z = -1.5 - k * 3;
        kit.tube('#fff6e4', 0.28, 0.28, 8.5, [s * 5.1, 0.5, z], 12).ball('#ffcf33', 0.5, [s * 5.1, 9.3, z]);
        for (let i = 0; i < 4; i++) kit.ball('#fffbe8', 0.19, [s * 5.1, 1.6 + i * 1.9, z + 0.3]);
        kit.ball(['#ef3d8c', '#5ff0e0', '#ff8a1f', '#fff6e4'][k]!, 0.62, [s * 4, 0.75, z - 1.4], [1, 0.8, 1]).ball('#2f8f46', 0.5, [s * 4, 0.35, z - 1.4]);
      }
      // Curtain.
      for (let i = 0; i < 12; i++) kit.tube('#b00c2c', 0.55, 0.62, 14, [s * (10.6 + (i % 2) * 0.35), 0, -0.5 - i], 8);
    }
    return kit;
  },
  act(piece) {
    const half = (s: number) => {
      const kit = new Kit();
      for (let i = 0; i < 9; i++) kit.tube(i % 2 ? '#b00c2c' : '#d81a3c', 0.62, 0.7, 17, [s * (0.5 + i * 0.95), 0, (i % 2) * 0.3], 10);
      return piece(kit.box('#ffcf33', 8.6, 0.5, 0.9, [s * 4.3, 0.2, 0.3]));
    };
    const [left, right] = [half(-1), half(1)];
    const stand = piece(new Kit().tube('#16131c', 1.2, 1.2, 0.25, [0, 0, 0], 20).tube('#c9d2d8', 0.12, 0.12, 6.4, [0, 0, 0], 8).tube('#16131c', 0.5, 0.36, 1.4, [0, 6, 0], 14).ball('#c9d2d8', 0.85, [0, 7.9, 0]));
    const mesh = group(stand, left, right);
    left.visible = right.visible = false;
    return {
      mesh,
      hit: 0.5,
      noise: 'SIPARIO',
      approach: (near, time) => stand.rotation.set(0.05 * near * Math.sin(time * 3), 0, 0.08 * Math.sin(time * 2)),
      play(t) {
        left.visible = right.visible = true;
        const shut = ease(0.08, 0.46, t) - ease(0.6, 1, t);
        left.position.set(-9 * (1 - shut), 0, 4.2 - mesh.position.z);
        right.position.set(9 * (1 - shut), 0, 4.2 - mesh.position.z);
      },
    };
  },
};

// ---- Home ------------------------------------------------------------------------------------------------------------
const fluke = (r: number) => {
  const s = new Shape();
  s.moveTo(-0.16 * r, 0).quadraticCurveTo(-0.2 * r, r, -r, 1.9 * r).quadraticCurveTo(-0.2 * r, 1.75 * r, 0, 1.45 * r).quadraticCurveTo(0.2 * r, 1.75 * r, r, 1.9 * r).quadraticCurveTo(0.2 * r, r, 0.16 * r, 0);
  return s;
};
/** A hand held up, from the back, as it is just before a slap: nails varnished. About 3 high. */
export const hand = (kit: Kit, skin: string, nail: string, [x, y, z]: [number, number, number], size = 1, lean = 0) => {
  const at = (right: number, up: number, near = 0): [number, number, number] => [x + (right * Math.cos(lean) + up * Math.sin(lean)) * size, y + (up * Math.cos(lean) - right * Math.sin(lean)) * size, z + near * size];
  kit.box(skin, 0.86 * size, 0.55 * size, 0.5 * size, at(0, 0), [0, 0, -lean]).box(skin, 1.5 * size, 1.15 * size, 0.52 * size, at(0, 0.45), [0, 0, -lean]);
  for (const [right, long, out] of [[-0.57, 1.05, -0.2], [-0.19, 1.35, -0.06], [0.19, 1.25, 0.07], [0.57, 0.9, 0.22], [0.78, 0.85, 0.95]] as const) {
    const from = out > 0.5 ? 0.62 : 1.5;
    const turn = lean + out;
    const tip = at(right + Math.sin(out) * long, from + Math.cos(out) * long);
    kit.tube(skin, 0.17 * size, 0.2 * size, long * size, at(right, from), 10, [0, 0, -turn]).ball(skin, 0.175 * size, tip);
    kit.ball(nail, 0.15 * size, [tip[0], tip[1], tip[2] + 0.1 * size], [0.85, 1.25, 0.75], [0, 0, -turn]);
  }
  return kit;
};
const home: Place = {
  floor: { a: PAINT[6]!.floor, b: '#7d0f45', kind: 5 },
  sky: PAINT[6]!.sky,
  light: ['#fff0e0', 2.9, '#3fd6c0', 1.5],
  ink: ['#fff6e4', '#ffe14a', '#a7fff0'],
  tune: 'pensiero',
  local: { coat: '#ff9db8', legs: '#7d0f45', hat: 'madre' },
  street(kit) {
    // Woods of tails, and a field of hands, ripe, out of the ground as far as the fingers.
    for (const [x, z, r, paint] of [[-5.6, -3, 3.4, '#6b2fd0'], [-7.6, -8, 4.6, '#2b1aa0'], [6, -5, 3.8, '#1233c4'], [7.6, -10.5, 5, '#6b2fd0']] as const) kit.cut(paint, fluke(r), 0.5, [x, 0, z], [0, x < 0 ? 0.35 : -0.35, 0]);
    for (const [x, z, size, lean] of [[-3.7, -1.5, 0.5, 0.1], [-4.1, -5.4, 0.62, -0.12], [-3.6, -9.6, 0.42, 0.2], [3.9, -2.2, 0.6, -0.15], [4.4, -7.8, 0.5, 0.1], [3.8, -11, 0.66, 0.05]] as const) hand(kit, '#ffc4a3', '#ff2d6f', [x, -1.1 * size * 1.5, z], size * 1.5, lean);
    return kit.ball('#ffe14a', 0.3, [-4.7, 0.25, -7.4]).ball('#ffe14a', 0.2, [4.9, 0.15, -4.8]);
  },
  act(piece) {
    // Somebody up there taps.
    const fin = new Shape();
    fin.moveTo(-0.9, 20).lineTo(-1.1, 6).quadraticCurveTo(-2.2, 2, 0, 0).quadraticCurveTo(2.2, 2, 1.1, 6).lineTo(0.9, 20);
    const kit = new Kit().cut('#e8b04a', fin, 0.9, [0, 0, -0.45]);
    for (let i = -2; i <= 2; i++) kit.box('#a86a1c', 0.1, 5, 1.1, [i * 0.45, 1.2 + Math.abs(i) * 0.7, 0], [0, 0, -i * 0.06]);
    const mesh = group(piece(kit));
    return {
      mesh,
      hit: 0.5,
      noise: 'TOC',
      approach: (near, time) => mesh.position.setY(6.5 - 1.5 * near + 0.5 * Math.sin(time * 1.8)),
      play(t, from) {
        mesh.position.z = mix(from, -0.6, ease(0, 0.4, t));
        mesh.position.y = 5 + 2.4 * ease(0, 0.34, t) - 6.9 * ease(0.38, 0.5, t) ** 2 + 16 * ease(0.56, 1, t);
      },
    };
  },
};

export const PLACES: Place[] = [piazza, bar, office, beach, flats, festival, home];

/** A place as it stands: its street, who works there and its last act, going up or down together. */
export class Setting {
  readonly root = new Group();
  readonly act: Act;
  readonly local: ReturnType<typeof clerk>;
  private readonly street: Mesh[];
  private readonly stand: IUniform<Vector2> = { value: new Vector2(0, 1) };

  constructor(readonly place: Place) {
    const material = solid(this.stand);
    const piece = (kit: Kit) => {
      const mesh = new Mesh(kit.done(), material);
      mesh.castShadow = mesh.receiveShadow = true;
      mesh.frustumCulled = false;
      return mesh;
    };
    // Only what is near needs a shadow.
    this.street = [3, 4].map((blocks) => {
      const mesh = new Mesh(place.street(new Kit()).done(FLOOR, blocks, BLOCK), material);
      mesh.castShadow = mesh.receiveShadow = blocks === 3;
      mesh.frustumCulled = false;
      return mesh;
    });
    this.act = place.act(piece);
    this.act.mesh.position.set(0, FLOOR, -70);
    this.local = clerk(place.local, material);
    this.local.group.position.set(3.5, FLOOR, -6.4);
    this.root.add(...this.street, this.act.mesh, this.local.group);
  }
  /** How far the front has come; `rising` or going flat. */
  front(x: number, rising: boolean) {
    this.stand.value.set(x, rising ? 1 : -1);
  }
  scroll(travel: number) {
    this.street.forEach((mesh, i) => (mesh.position.z = (travel % BLOCK) + BLOCK * (1 - 3 * i)));
  }
  dispose() {
    this.root.removeFromParent();
    this.root.traverse((o) => {
      if (o instanceof Mesh) o.geometry.dispose();
    });
    (this.street[0]!.material as { dispose(): void }).dispose();
  }
}
