// The toad, the king, his crown, and the things the toad finds. Everybody here is made of a few round solids.
import { Group, Mesh, Shape, Vector3 } from 'three';
import { Kit, type Three } from './kit';
import { FLOOR, piece } from './matter';

const clamp = (x: number, a: number, b: number) => Math.max(a, Math.min(b, x));

/** Chamberlain to His Majesty. Has seen everything, believes none of it. */
export class Toad {
  readonly group = new Group();
  private readonly body = new Group();
  private readonly throat: Mesh;
  private readonly lids: Mesh;
  private readonly lantern = new Group();
  /** Where his lantern hangs, in the world. */
  readonly light = new Vector3();
  private talk = 0;
  private blink = 3;
  private squash = 0;
  private speed = 0;
  private swing = 0;

  constructor() {
    const skin = '#6f8f3f';
    const dark = '#48622a';
    const kit = new Kit().ball(skin, 0.62, [0, 0.5, 0], [1.08, 0.86, 0.95]).ball(skin, 0.5, [0, 1.14, 0.1], [1.22, 0.72, 0.95]);
    // A wide mouth, turned down.
    kit.hoop('#26341a', 0.5, 0.022, [0, 0.72, 0.16], [0.42, 0, 0.42], Math.PI - 0.84);
    for (const s of [-1, 1]) {
      kit.ball(skin, 0.23, [s * 0.31, 1.5, 0.16]).ball('#e9c64a', 0.18, [s * 0.32, 1.5, 0.25]).ball('#0c0a10', 0.085, [s * 0.32, 1.475, 0.405], [1.35, 0.62, 0.5]);
      kit.ball(skin, 0.33, [s * 0.56, 0.2, 0.12], [0.8, 0.8, 1.35]).ball(dark, 0.17, [s * 0.52, 0.03, 0.56], [1.5, 0.4, 1]);
      kit.ball(skin, 0.14, [s * 0.5, 0.62, 0.42], [1, 2, 1], [0.5, 0, s * 0.3]).ball(dark, 0.11, [s * 0.4, 0.34, 0.66], [1.4, 0.6, 1]);
      kit.ball(dark, 0.07, [s * 0.5, 1.28, -0.1]).ball(dark, 0.05, [s * 0.36, 1.37, -0.18]).ball(dark, 0.06, [s * 0.14, 1.46, -0.16]);
    }
    // The ruff, and the chain of his office.
    for (let i = 0; i < 18; i++) {
      const a = (i / 18) * Math.PI * 2;
      kit.ball('#e6e2ee', 0.13, [Math.sin(a) * 0.66, 0.84 + 0.02 * Math.cos(i * Math.PI), Math.cos(a) * 0.6 + 0.04], [0.85, 0.85, 1.5], [0, a, 0]);
    }
    for (let i = -4; i <= 4; i++) kit.ball('#d9a13a', 0.055, [i * 0.1, 0.38 + 0.022 * i * i, 0.63 - 0.008 * i * i]);
    kit.tube('#d9a13a', 0.13, 0.13, 0.05, [0, 0.27, 0.62], 12, [Math.PI / 2 - 0.15, 0, 0]);
    this.body.add(piece(kit));
    this.throat = piece(new Kit().ball('#b9c07a', 0.3, [0, 0, 0], [1.25, 0.8, 0.8]));
    this.throat.position.set(0, 0.93, 0.34);
    // Half closed, at his most awake.
    const lids = new Kit();
    for (const s of [-1, 1]) lids.ball('#5b7a33', 0.2, [s * 0.32, 0, 0.25], [1.04, 0.62, 1.04]);
    this.lids = piece(lids);
    this.body.add(this.throat, this.lids);

    const seat = new Kit();
    for (const [x, y, z, r] of [[0, -0.45, 0, 1.2], [-0.95, -0.55, 0.25, 0.75], [0.8, -0.6, 0.3, 0.7]] as const) seat.ball('^#6f7392', r, [x, y, z], [1.05, 0.62, 0.9]);
    // The staff, and on its arm the lantern.
    seat.tube('#3a2a22', 0.035, 0.05, 2.5, [-1.05, -0.3, 0.1], 6).tube('#3a2a22', 0.03, 0.03, 0.62, [-1.07, 2.12, 0.1], 5, [0, 0, 1.25]);
    const rock = piece(seat);
    const lamp = new Kit().tube('#2a2022', 0.02, 0.02, 0.2, [0, -0.2, 0], 4).cone('#2a2022', 0.24, 0.2, [0, -0.38, 0], 6).tube('!#ffb040', 0.14, 0.14, 0.34, [0, -0.72, 0], 6).tube('#2a2022', 0.2, 0.2, 0.05, [0, -0.77, 0], 6);
    for (let i = 0; i < 6; i++) lamp.tube('#2a2022', 0.014, 0.014, 0.36, [Math.sin(i * 1.047) * 0.17, -0.73, Math.cos(i * 1.047) * 0.17], 4);
    this.lantern.add(piece(lamp));
    this.lantern.position.set(-1.62, 2.3, 0.1);
    this.body.position.y = 0.22;
    this.group.add(rock, this.body, this.lantern);
  }

  speak(seconds: number) {
    this.talk = seconds;
  }
  poke() {
    this.squash = 0.3;
    this.speed = -3;
  }
  /** Out of the corner of his eye. */
  touch() {
    this.swing = 1;
  }
  update(dt: number, time: number) {
    for (let i = 0; i < 4; i++) {
      this.speed += (-300 * this.squash - 11 * this.speed) * (dt / 4);
      this.squash += this.speed * (dt / 4);
    }
    this.talk = Math.max(0, this.talk - dt);
    const say = this.talk > 0 ? 1 : 0;
    const q = clamp(this.squash + 0.018 * Math.sin(time * 1.7), -0.4, 0.4);
    this.body.scale.set(1 + q * 0.4, 1 - q, 1 + q * 0.4);
    this.body.rotation.y = 0.05 * Math.sin(time * 0.4);
    const puff = 0.55 + 0.06 * Math.sin(time * 1.7) + say * (0.4 + 0.28 * Math.sin(time * 21) * Math.sin(time * 8.3));
    this.throat.scale.setScalar(puff);
    if ((this.blink -= dt) < 0) this.blink = 2.5 + Math.random() * 4;
    const shut = this.blink < 0.16 ? 1 : 0;
    this.lids.position.y = 1.615 - 0.1 * shut;
    this.lids.scale.y = 1 + 0.5 * shut;
    this.swing *= Math.exp(-dt * 1.4);
    this.lantern.rotation.z = 0.05 * Math.sin(time * 1.1) + this.swing * 0.5 * Math.sin(time * 6);
    this.light.set(-1.62, 1.75, 0.35).multiplyScalar(this.group.scale.x).applyAxisAngle(UP, this.group.rotation.y).add(this.group.position);
  }
}
const UP = new Vector3(0, 1, 0);

/** Beaten gold. */
export const crown = () => {
  const kit = new Kit().tube('#e0a530', 0.3, 0.27, 0.17, [0, 0, 0], 14);
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * Math.PI * 2;
    kit.cone('#e0a530', 0.1, 0.27, [Math.sin(a) * 0.28, 0.15, Math.cos(a) * 0.28], 4, [0, a, 0]).ball('#ffe08a', 0.04, [Math.sin(a) * 0.29, 0.43, Math.cos(a) * 0.29]).ball(i % 2 ? '#c0203a' : '#2a6fc0', 0.045, [Math.sin(a) * 0.29, 0.085, Math.cos(a) * 0.29]);
  }
  return piece(kit);
};

/** He had a nice time. */
export class King {
  readonly group = new Group();
  private readonly head: Mesh;
  readonly crown = new Group();
  private talk = 0;
  constructor() {
    const kit = new Kit();
    // His colours. His napkin.
    for (let i = 0; i < 6; i++) kit.tube(i % 2 ? '#17121c' : '#d9651a', 0.62 - i * 0.065, 0.69 - i * 0.065, 0.26, [0, i * 0.26, 0], 16);
    kit.ball('#d9651a', 0.45, [0, 1.42, 0], [1.05, 0.7, 0.9]);
    for (let i = 0; i < 12; i++) kit.ball('#f0ece4', 0.14, [Math.sin(i * 0.5236) * 0.34, 1.6, Math.cos(i * 0.5236) * 0.31]);
    kit.cut('#f4f0ff', napkin(), 0.03, [0, 1.52, 0.42], [-0.12, 0, 0]).ball('#b0402a', 0.05, [0.08, 1.2, 0.5], [1, 0.8, 0.4]);
    for (const s of [-1, 1]) kit.tube('#d9651a', 0.11, 0.16, 0.66, [s * 0.38, 1.42, 0.05], 8, [0.5, 0, s * 2.1]).ball('#e6a98a', 0.13, [s * 0.94, 1.1, 0.23]);
    // In one hand a candle, in the other the fork.
    kit.tube('#efe6d0', 0.07, 0.07, 0.42, [-0.95, 1.16, 0.25], 8).ball('!#ffc062', 0.1, [-0.95, 1.7, 0.25], [0.7, 1.6, 0.7]);
    kit.tube('#c9d2e0', 0.025, 0.025, 0.7, [0.95, 0.95, 0.25], 6).box('#c9d2e0', 0.22, 0.05, 0.04, [0.95, 1.62, 0.25]);
    for (const x of [-0.09, 0, 0.09]) kit.box('#c9d2e0', 0.035, 0.24, 0.035, [0.95 + x, 1.64, 0.25]);
    const head = new Kit().ball('#e6a98a', 0.36, [0, 0.3, 0], [1, 1.05, 0.95]).ball('#d8674e', 0.1, [0, 0.27, 0.37]).ball('#f0ece4', 0.34, [0, 0.03, 0.14], [1.02, 0.95, 0.8]).ball('#f0ece4', 0.17, [-0.13, 0.17, 0.34], [1.3, 0.6, 0.7], [0, 0, 0.3]).ball('#f0ece4', 0.17, [0.13, 0.17, 0.34], [1.3, 0.6, 0.7], [0, 0, -0.3]);
    for (const s of [-1, 1]) head.ball('#fff', 0.075, [s * 0.14, 0.4, 0.3]).ball('#120c14', 0.04, [s * 0.14, 0.4, 0.365]).ball('#f0ece4', 0.07, [s * 0.15, 0.51, 0.31], [1.4, 0.5, 0.7], [0, 0, s * 0.3]).ball('#f0ece4', 0.14, [s * 0.34, 0.24, -0.02], [0.7, 1.5, 1]);
    this.head = piece(head);
    this.head.position.y = 1.72;
    this.crown.add(crown());
    this.crown.position.set(0, 0.56, 0);
    this.head.add(this.crown);
    this.group.add(piece(kit), this.head);
    this.group.visible = false;
  }
  speak(seconds: number) {
    this.talk = seconds;
  }
  update(dt: number, time: number) {
    this.talk = Math.max(0, this.talk - dt);
    const say = this.talk > 0 ? 1 : 0;
    this.head.rotation.set(0.09 * say * Math.sin(time * 15), 0.2 * Math.sin(time * 0.7), 0.07 * Math.sin(time * 1.1));
    this.head.position.y = 1.72 + 0.03 * say * Math.abs(Math.sin(time * 15));
  }
}
const napkin = () => {
  const s = new Shape();
  s.moveTo(-0.26, 0).lineTo(0.26, 0).lineTo(0.03, -0.62).lineTo(-0.03, -0.62).lineTo(-0.26, 0);
  return s;
};

export type Thing = 'letter' | 'lemon' | 'helmet' | 'bottle';
const LAID: Record<Thing, (kit: Kit) => void> = {
  letter(kit) {
    const tilt: Three = [-0.5, 0, 0];
    kit.box('#ead9ae', 1.25, 1.5, 0.04, [0, 0.1, 0], tilt).ball('#b3202a', 0.15, [0, 0.35, 0.08], [1, 1, 0.5]);
    for (let i = 0; i < 4; i++) kit.box('#4a3426', i === 3 ? 0.5 : 0.9, 0.05, 0.05, [0, 1.36 - i * 0.2, -0.64 + i * 0.11], tilt);
    for (const y of [0.06, 1.42]) kit.tube('#d8c290', 0.08, 0.08, 1.36, [0.68, y, y > 1 ? -0.72 : 0.02], 8, [0, 0, Math.PI / 2]);
  },
  lemon(kit) {
    kit.tube('#d8d6e6', 0.95, 0.6, 0.12, [0, 0.05, 0], 24).tube('#b9b6cc', 0.98, 0.98, 0.03, [0, 0.17, 0], 24).ball('#fff23a', 0.42, [0, 0.52, 0], [1.28, 1, 1], [0, 0.5, 0.15]).ball('#fff23a', 0.13, [0.47, 0.6, -0.26], [1.2, 1, 1]).ball('#4f8a2c', 0.13, [-0.5, 0.42, 0.27], [1.6, 0.4, 0.9]);
  },
  helmet(kit) {
    kit.ball('#9aa3bb', 0.6, [0, 0.62, 0], [0.94, 1.12, 1.04]).box('#05050a', 0.86, 0.12, 0.2, [0, 0.62, 0.5]).tube('#d99a3a', 0.6, 0.72, 0.2, [0, 0, 0], 18).box('#d99a3a', 0.09, 0.95, 0.14, [0, 0.3, 0.55]);
    // The scale.
    kit.ball('#bfe6ff', 0.2, [0.42, 0.98, 0.5], [1, 1.1, 0.3], [0, 0.6, 0]);
  },
  bottle(kit) {
    kit.tube('#1f5a34', 0.3, 0.3, 0.95, [0, 0, 0], 14).tube('#1f5a34', 0.1, 0.3, 0.3, [0, 0.95, 0], 14).tube('#1f5a34', 0.1, 0.1, 0.38, [0, 1.25, 0], 10).tube('#9a2a2a', 0.12, 0.12, 0.2, [0, 1.46, 0], 10).tube('#e6dcc0', 0.307, 0.307, 0.42, [0, 0.28, 0], 14).hoop('#c0203a', 0.13, 0.035, [0, 1.22, 0], [Math.PI / 2, 0, 0]);
  },
};
/** What the toad has found bobs up beside him, one thing at a time. */
export class Evidence {
  readonly group = new Group();
  private readonly laid = new Map<Thing, Mesh>();
  private now: Thing | null = null;
  private up = 0;
  show(thing: Thing | null) {
    this.now = thing;
    if (thing && !this.laid.has(thing)) {
      const kit = new Kit();
      LAID[thing](kit);
      const mesh = piece(kit);
      mesh.visible = false;
      this.laid.set(thing, mesh);
      this.group.add(mesh);
    }
  }
  update(dt: number, time: number) {
    const here = [...this.laid].find(([, mesh]) => mesh.visible)?.[0] ?? null;
    this.up = clamp(this.up + (here && here === this.now ? dt : -dt) * 1.7, 0, 1);
    if (!this.up && here !== this.now) for (const [thing, mesh] of this.laid) mesh.visible = thing === this.now;
    const k = this.up * this.up * (3 - 2 * this.up);
    this.group.visible = this.up > 0;
    this.group.position.y = FLOOR - 1.9 * (1 - k) + 0.05 * Math.sin(time * 1.5);
    this.group.rotation.set(0.05 * Math.sin(time * 1.1), 0.25 + 0.1 * Math.sin(time * 0.6), 0.05 * Math.sin(time * 1.3 + 1));
  }
}
