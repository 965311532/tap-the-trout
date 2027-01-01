// One hat a day, the same for everybody. It falls out of the sky.
import { Mesh, MeshLambertMaterial, Shape, type Group } from 'three';
import type { Rig } from '../trout/rig';
import { Kit } from './kit';
import { matter, standing } from './matter';


const TAU = Math.PI * 2;
export const HATS: ((kit: Kit) => Kit)[] = [
  // A coffee pot.
  (k) => k.tube('#aeb9c0', 0.22, 0.34, 0.44, [0, 0, 0], 8).tube('#7f8a91', 0.24, 0.24, 0.07, [0, 0.44, 0], 8).tube('#c6d0d6', 0.34, 0.22, 0.44, [0, 0.51, 0], 8).cone('#c6d0d6', 0.34, 0.16, [0, 0.95, 0], 8).ball('#16131c', 0.07, [0, 1.13, 0]).box('#16131c', 0.34, 0.08, 0.09, [0.45, 0.82, 0]).box('#16131c', 0.08, 0.45, 0.09, [0.6, 0.45, 0]),
  // A traffic cone.
  (k) => k.box('#ff5a14', 0.8, 0.07, 0.8, [0, 0, 0]).tube('#ff5a14', 0.2, 0.3, 0.35, [0, 0.07, 0]).tube('#fffaf0', 0.14, 0.2, 0.22, [0, 0.42, 0]).tube('#ff5a14', 0.05, 0.14, 0.34, [0, 0.64, 0]),
  // A plunger.
  (k) => k.ball('#c7161d', 0.36, [0, 0.02, 0], [1, 0.62, 1]).tube('#c7161d', 0.38, 0.4, 0.1, [0, -0.05, 0]).tube('#d9a35a', 0.055, 0.055, 1.15, [0, 0.2, 0], 8, [0, 0, 0.14]),
  // A paper boat.
  (k) => {
    const hull = new Shape();
    hull.moveTo(-0.75, 0.42).lineTo(-0.34, 0).lineTo(0.34, 0).lineTo(0.75, 0.42).lineTo(0, 0.2).lineTo(-0.75, 0.42);
    const sail = new Shape();
    sail.moveTo(-0.3, 0.24).lineTo(0, 0.86).lineTo(0.3, 0.24).lineTo(-0.3, 0.24);
    return k.cut('#fffdf0', hull, 0.3, [0, 0, -0.15]).cut('#e8e2cc', sail, 0.08, [0, 0, -0.04]);
  },
  // Panettone.
  (k) => {
    k.tube('#c98a3a', 0.38, 0.34, 0.42, [0, 0, 0], 20).ball('#7a3b14', 0.44, [0, 0.46, 0], [1, 0.62, 1]);
    for (let i = 0; i < 9; i++) k.ball(i % 2 ? '#2a1236' : '#ff8a1f', 0.05, [0.3 * Math.cos(i * 2.4), 0.62, 0.3 * Math.sin(i * 2.4)]);
    return k;
  },
  // A colander.
  (k) => {
    k.ball('#dfe6ea', 0.46, [0, 0.06, 0], [1, 0.72, 1]).tube('#aeb9c0', 0.52, 0.52, 0.05, [0, 0, 0], 22);
    for (let i = 0; i < 16; i++) k.ball('#241a2c', 0.035, [0.4 * Math.cos((i / 8) * TAU), i < 8 ? 0.2 : 0.3, 0.4 * Math.sin((i / 8) * TAU)]);
    return k.hoop('#16131c', 0.12, 0.035, [0.6, 0.05, 0]).hoop('#16131c', 0.12, 0.035, [-0.6, 0.05, 0]);
  },
  // An aubergine.
  (k) => k.ball('#4a1260', 0.34, [0, 0.24, 0], [1, 0.9, 1]).ball('#4a1260', 0.24, [0.1, 0.62, 0], [1, 1.5, 1], [0, 0, -0.25]).cone('#2f8f46', 0.2, 0.22, [0.17, 0.88, 0], 6, [0, 0, -0.25]).tube('#2f8f46', 0.04, 0.05, 0.2, [0.2, 1.02, 0], 6, [0, 0, -0.4]),
  // A beach umbrella.
  (k) => k.tube('#fffaf0', 0.035, 0.035, 0.8, [0, 0, 0], 6).cone('#d2231a', 0.72, 0.32, [0, 0.7, 0], 8).cone('#fffaf0', 0.36, 0.17, [0, 0.87, 0], 8).ball('#ffd23f', 0.06, [0, 1.05, 0]),
  // A wedding cake.
  (k) => k.tube('#fffaf0', 0.42, 0.42, 0.24, [0, 0, 0]).tube('#ff9db8', 0.3, 0.3, 0.22, [0, 0.24, 0]).tube('#fffaf0', 0.18, 0.18, 0.2, [0, 0.46, 0]).ball('#d2231a', 0.09, [0, 0.72, 0]),
  // The telephone from the hall.
  (k) => k.box('#c7161d', 0.7, 0.3, 0.55, [0, 0, 0]).tube('#fffaf0', 0.19, 0.19, 0.06, [0, 0.16, 0.26], 16, [Math.PI / 2 - 0.5, 0, 0]).box('#16131c', 0.8, 0.11, 0.16, [0, 0.42, 0]).ball('#16131c', 0.13, [-0.38, 0.38, 0]).ball('#16131c', 0.13, [0.38, 0.38, 0]),
];

/** Rides on her head, which is a rigid part of the rig. */
export function hatter(trout: Group, rig: Rig) {
  const material = matter(new MeshLambertMaterial({ vertexColors: true }), standing);
  let hat: Mesh | null = null;
  let fall = 0;
  let wobble = 0;
  return {
    wear(which: number, falling: boolean) {
      hat?.removeFromParent();
      hat?.geometry.dispose();
      hat = new Mesh(HATS[which]!(new Kit()).done(), material);
      hat.castShadow = true;
      hat.frustumCulled = false;
      trout.add(hat);
      fall = falling ? 9 : 0;
    },
    off() {
      hat?.removeFromParent();
      hat = null;
    },
    /** True on the picture in which it lands. */
    update(dt: number): boolean {
      if (!hat) return false;
      const was = fall;
      fall = Math.max(0, fall - dt * (4 + (9 - fall) * 3.4));
      const landed = was > 0 && fall === 0;
      if (landed) wobble = 1;
      wobble = Math.max(0, wobble - dt * 1.1);
      const q = rig.uTurn.value[5]!;
      const p = rig.uSpine.value[5]!;
      hat.quaternion.set(q.x, q.y, q.z, q.w);
      hat.position.set(0, 0.43 * p.w + fall, 0).applyQuaternion(hat.quaternion);
      hat.position.set(hat.position.x + p.x, hat.position.y + p.y, hat.position.z + p.z);
      hat.rotateZ(0.24 + 0.35 * wobble * Math.sin(wobble * 26));
      return landed;
    },
  };
}
