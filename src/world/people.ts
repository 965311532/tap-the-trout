// The people: wooden puppets, a cone and a ball each. Old men who came to watch, whoever works in a place, and the toad.
import { Group, Mesh, Shape, type Material } from 'three';
import { Kit } from './kit';
import { FLOOR } from './matter';

export type Look = { coat: string; legs: string; hat: 'vigile' | 'barista' | 'timbro' | 'bagnino' | 'amministratrice' | 'presentatore' | 'madre' };
const SKIN = '#f0b48c';
const piece = (kit: Kit, material: Material) => {
  const mesh = new Mesh(kit.done(), material);
  mesh.castShadow = mesh.receiveShadow = true;
  mesh.frustumCulled = false;
  return mesh;
};
const face = (kit: Kit, skin = SKIN, nose = 0.55) => {
  kit.ball(skin, 0.52, [0, 0.45, 0], [1, 1.15, 1]).cone('#e0785a', 0.17, nose, [0, 0.42, 0.42], 10, [Math.PI / 2, 0, 0]);
  for (const x of [-0.2, 0.2]) kit.ball('#fffdf4', 0.13, [x, 0.66, 0.42]).ball('#120a18', 0.07, [x, 0.66, 0.53]);
  return kit;
};

/** What every puppet can do: nod when it speaks, look, jump when the ground does. */
class Puppet {
  readonly group = new Group();
  private nod = 0;
  private hop = 0;
  private speed = 0;
  constructor(readonly body: Mesh, readonly head: Mesh, private readonly neck: number, private readonly beat: number) {
    head.position.y = neck;
    this.group.add(body, head);
  }
  speak() {
    this.nod = 1;
  }
  jump(power: number) {
    if (this.hop <= 0.01) this.speed = power;
  }
  update(dt: number, time: number) {
    this.nod = Math.max(0, this.nod - dt * 0.55);
    this.speed -= 22 * dt;
    this.hop = Math.max(0, this.hop + this.speed * dt);
    if (!this.hop) this.speed = Math.max(0, this.speed);
    const idle = Math.sin(time * 1.7 + this.beat);
    this.head.rotation.set(0.1 * idle + 0.3 * this.nod * Math.sin(time * 17), 0.25 * Math.sin(time * 0.6 + this.beat), 0.16 * this.nod * Math.sin(time * 11));
    this.head.position.y = this.neck + 0.14 * this.nod * Math.abs(Math.sin(time * 17));
    this.body.scale.set(1 - 0.012 * idle, 1 + 0.02 * idle, 1);
    this.group.position.y = FLOOR + this.hop;
  }
}

/** An old man with his hands behind his back. */
export function pensioner(i: number, material: Material) {
  const coat = ['#5b6b73', '#7a5a3a', '#31506b', '#6a7a4a', '#83455a'][i % 5]!;
  const kit = new Kit().tube('#241a2c', 0.16, 0.2, 0.9, [-0.24, 0, 0], 8).tube('#241a2c', 0.16, 0.2, 0.9, [0.24, 0, 0], 8);
  // He leans forward to see better.
  kit.tube(coat, 0.34, 0.78, 1.9, [0, 0.8, -0.1], 14, [0.2, 0, 0]);
  for (const s of [-1, 1]) kit.tube(coat, 0.15, 0.17, 1.15, [s * 0.62, 1.15, -0.1], 8, [-0.5, 0, s * -0.25]).ball(SKIN, 0.17, [s * 0.2, 1.16, -0.72]);
  const head = face(new Kit(), SKIN, 0.7 + 0.12 * (i % 3)).box('#fffdf4', 0.5, 0.12, 0.16, [0, 0.2, 0.45]);
  const hat = ['#3a2a22', '#8a8f78', '#1f2a4a'][i % 3]!;
  if (i % 2) head.tube(hat, 0.5, 0.56, 0.34, [0, 0.86, 0], 14).tube(hat, 0.86, 0.86, 0.07, [0, 0.84, 0], 18);
  else head.ball(hat, 0.57, [0, 0.9, 0], [1, 0.42, 1]).box(hat, 0.7, 0.06, 0.4, [0, 0.84, 0.55]);
  return new Puppet(piece(kit, material), piece(head, material), 2.6, i * 1.9);
}

/** Whoever works here. */
export function clerk({ coat, legs, hat }: Look, material: Material) {
  const mother = hat === 'madre';
  const kit = new Kit().tube(legs, 0.2, 0.24, 1, [-0.28, 0, 0], 8).tube(legs, 0.2, 0.24, 1, [0.28, 0, 0], 8);
  kit.tube(coat, 0.42, hat === 'amministratrice' || mother ? 1.05 : 0.72, 2.1, [0, 0.85, 0], mother ? 24 : 6);
  const head = mother ? new Kit() : face(new Kit());
  const arms = (paint: string, tilt: number) => {
    for (const s of [-1, 1]) kit.tube(paint, 0.15, 0.2, 1.3, [s * 0.5, 2.55, 0.1], 8, [0.7, 0, s * (Math.PI - tilt)]).ball(mother ? '#ffe14a' : SKIN, 0.2, [s * (0.5 + 1.3 * Math.sin(tilt)), 2.55 - 1.3 * Math.cos(tilt) * 0.76, 0.1 + 0.8]);
  };
  if (hat === 'vigile') {
    head.tube('#fffaf0', 0.5, 0.56, 1, [0, 0.9, 0], 14).ball('#fffaf0', 0.5, [0, 1.9, 0], [1, 0.6, 1]).tube('#16131c', 0.58, 0.58, 0.1, [0, 0.9, 0], 14).ball('#ffd23f', 0.14, [0, 1.35, 0.5]);
    arms('#2b2f77', 1.2);
    kit.box('#fffaf0', 0.2, 2, 0.1, [0, 0.95, 0.52], [-0.13, 0, 0.5]);
  } else if (hat === 'barista') {
    head.box('#d2231a', 1, 0.35, 0.7, [0, 0.95, 0]).box('#16131c', 0.62, 0.12, 0.2, [0, 0.24, 0.48]);
    arms('#fffaf0', 0.7);
    kit.box('#d2231a', 0.9, 1.3, 0.14, [0, 0.9, 0.58], [-0.1, 0, 0]);
  } else if (hat === 'timbro') {
    head.ball('#8a5a3a', 0.5, [0, 0.85, -0.16], [1.05, 0.5, 1]).hoop('#16131c', 0.17, 0.035, [-0.2, 0.66, 0.5]).hoop('#16131c', 0.17, 0.035, [0.2, 0.66, 0.5]);
    arms('#8a7a52', 0.9);
    kit.box('#fffdf0', 1.3, 1.5, 0.08, [0.2, 1.3, 1], [-0.3, 0, 0.1]).cone('#c7161d', 0.15, 1.1, [0, 1.5, 0.6], 4, [Math.PI, 0, 0]);
  } else if (hat === 'bagnino') {
    head.ball('#ffd23f', 0.56, [0, 0.82, -0.08], [1.05, 0.62, 1.05]).box('#16131c', 0.85, 0.24, 0.12, [0, 0.56, 0.5]);
    arms('#f4c09a', 0.5);
    kit.hoop('#fffaf0', 0.85, 0.22, [0, 1.2, 0], [Math.PI / 2 - 0.15, 0, 0]).ball('#d2231a', 0.1, [0.1, 2.1, 0.6]);
  } else if (hat === 'amministratrice') {
    head.ball('#ff8a1f', 0.85, [0, 1, -0.1], [1, 0.8, 0.9]).ball('#ff8a1f', 0.4, [0, 1.75, -0.1]).ball('#d2231a', 0.12, [0, 0.24, 0.5], [1.7, 0.7, 1]);
    arms('#c2185b', 1);
    for (let i = 0; i < 9; i++) kit.ball('#fffaf0', 0.13, [0.42 * Math.cos(i * 0.7), 2.75, 0.42 * Math.sin(i * 0.7)]);
  } else if (hat === 'presentatore') {
    head.ball('#16131c', 0.56, [0, 0.9, -0.12], [1, 0.55, 1]).box('#fffdf4', 0.5, 0.14, 0.12, [0, 0.2, 0.47]);
    arms('#101014', 1.35);
    kit.cone('#fffaf0', 0.36, 1.1, [0, 1.75, 0.35], 3, [Math.PI - 0.2, 0, 0]).box('#ef3d8c', 0.7, 0.26, 0.18, [0, 2.7, 0.5]).tube('#c9d2d8', 0.07, 0.07, 0.6, [0, 2.2, 0.9], 8).ball('#16131c', 0.18, [0, 2.9, 0.9]);
  } else {
    // Her mother: a trout of wood, with a handbag.
    head.ball('#ff9db8', 0.8, [0, 0.5, 0], [0.75, 1, 1.3]).cone('#ff9db8', 0.5, 1, [0, 0.35, 0.75], 12, [Math.PI / 2, 0, 0]);
    for (const s of [-1, 1]) head.ball('#fffdf4', 0.26, [s * 0.5, 0.85, 0.42]).ball('#120a18', 0.13, [s * 0.66, 0.85, 0.56]);
    head.cut('#7d0f45', fin(), 0.12, [-0.06, 1.05, 0.2], [0, Math.PI / 2, 0]).ball('#ffe14a', 0.16, [0.62, 0.1, 0.1]).ball('#ffe14a', 0.16, [-0.62, 0.1, 0.1]);
    arms('#ff9db8', 1);
    kit.box('#1233c4', 1, 0.75, 0.35, [1.2, 0.9, 0.9]).hoop('#1233c4', 0.35, 0.06, [1.2, 1.7, 0.9], [0, 0, 0], Math.PI);
  }
  return new Puppet(piece(kit, material), piece(head, material), 2.95, 0.7);
}

const fin = () => {
  const s = new Shape();
  s.moveTo(-0.6, 0).lineTo(0.5, 0).quadraticCurveTo(0.2, 0.9, -0.7, 1).lineTo(-0.6, 0);
  return s;
};

/** He sits on the radio. He does not count. */
export class Toad {
  readonly group = new Group();
  private readonly toad: Mesh;
  private readonly radio: Mesh;
  private readonly aerial: Mesh;
  private squash = 0;
  private speed = 0;
  private shake = 0;
  constructor(material: Material) {
    const skin = '#5c8f2a';
    const kit = new Kit().ball(skin, 0.5, [0, 0.36, 0], [1.1, 0.78, 1]).ball('#dfe6a0', 0.4, [0, 0.27, 0.19], [1, 0.72, 0.9]);
    for (const s of [-1, 1]) {
      kit.ball(skin, 0.2, [s * 0.25, 0.76, 0.16]).ball('#ffd23f', 0.14, [s * 0.26, 0.79, 0.27]).box('#120a18', 0.16, 0.05, 0.05, [s * 0.26, 0.77, 0.39]);
      kit.ball(skin, 0.24, [s * 0.47, 0.16, 0.08], [0.9, 0.8, 1.5]).ball('#3f6a1a', 0.07, [s * 0.36, 0.62, -0.16]).ball('#3f6a1a', 0.06, [s * 0.12, 0.72, -0.2]);
    }
    kit.box('#3f1a1a', 0.5, 0.035, 0.06, [0, 0.4, 0.475]);
    this.toad = piece(kit, material);
    this.toad.position.y = 0.98;
    const radio = new Kit().box('#e0108a', 1.5, 0.95, 0.55, [0, 0, 0]).box('#fff6e4', 1.3, 0.72, 0.06, [0, 0.11, 0.27]).box('#16131c', 0.6, 0.1, 0.05, [0.28, 0.63, 0.3]);
    for (let i = 0; i < 4; i++) radio.box('#e0108a', 0.55, 0.05, 0.05, [-0.3, 0.2 + i * 0.12, 0.3]);
    radio.ball('#16131c', 0.11, [0.28, 0.35, 0.33]).ball('#16131c', 0.08, [0.52, 0.35, 0.33]);
    this.radio = piece(radio, material);
    this.aerial = piece(new Kit().tube('#c9d2d8', 0.02, 0.03, 1.1, [0, 0, 0], 6).ball('#ffd23f', 0.07, [0, 1.1, 0]), material);
    this.aerial.position.set(0.62, 0.9, -0.1);
    this.group.add(this.radio, this.toad, this.aerial);
  }
  /** Does exactly what the trout does. */
  slap() {
    this.squash = 0.4;
    this.speed = -4;
  }
  tune() {
    this.shake = 1;
  }
  update(dt: number, time: number, quiet: boolean, beat: number) {
    for (let i = 0; i < 4; i++) {
      this.speed += (-420 * this.squash - 9 * this.speed) * (dt / 4);
      this.squash += this.speed * (dt / 4);
    }
    const q = Math.max(-0.4, Math.min(0.55, this.squash + 0.03 * Math.sin(time * 2.2)));
    this.toad.scale.set(1 + q * 0.5, 1 - q, 1 + q * 0.5);
    this.shake = Math.max(0, this.shake - dt * 2);
    const bump = quiet ? 0 : beat * 0.07;
    this.radio.scale.set(1 + bump, 1 - bump, 1);
    this.radio.rotation.z = 0.12 * this.shake * Math.sin(time * 40);
    this.aerial.rotation.z = (quiet ? -1.9 : -0.35) + 0.1 * Math.sin(time * 3) * (quiet ? 0 : 1);
  }
}
