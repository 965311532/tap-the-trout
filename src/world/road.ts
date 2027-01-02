// The ranking is a causeway between two waters: a stone for everybody who has questioned the trout, those of all time on the
// left, this month's on the right. The first stone is yours.
import { Group, Mesh, PerspectiveCamera, Shape, Vector3, type Object3D } from 'three';
import type { Row } from '../standings';
import { figure, say } from '../story';
import { DISTANCE, view } from '../view';
import { crown, type Toad } from './cast';
import { Kit } from './kit';
import { FLOOR, piece } from './matter';
import type { Place } from './places';
import { Plaque } from './plaque';

const APART = 5.4;
const START = 15;
const GOLD = '#f0c878';
const PALE = '#dfe3ff';
const SIDE = 2.25;
export type Spot = 'name' | 'privacy' | 'back';

/** A slab with a pointed top. */
const slab = (half: number, high: number) => {
  const s = new Shape();
  s.moveTo(-half, 0).lineTo(half, 0).lineTo(half, high * 0.68).quadraticCurveTo(half, high * 0.9, 0, high).quadraticCurveTo(-half, high * 0.9, -half, high * 0.68).lineTo(-half, 0);
  return s;
};

export class Road {
  readonly camera = new PerspectiveCamera(50, 1, 0.5, 200);
  readonly look: Place = {
    disc: 'moon', shine: '#cfd8ff', ink: '#262b62', high: '#0b0e33', fog: '#2a356f', deep: '#060a22', moon: ['#9aa6ff', -0.5, 0.6, 0.6],
    above: '#434d8c', below: '#1a2048', thick: [0.022, 0.6], night: [1, 0.8], build: () => {},
  };
  private readonly group = new Group();
  private readonly stones = new Group();
  private plaques: Plaque[] = [];
  private readonly mine = new Plaque(3, 1.5, GOLD);
  private readonly back = new Plaque(1.5, 0.5, GOLD);
  private readonly small: Mesh;
  private own: Mesh | null = null;
  private width = 1;
  private height = 1;
  private z = START;
  private speed = 0;
  private held = false;
  private end = START;
  private time = 0;
  /** While a name is being written: the stone comes close. */
  writing = false;
  private close = 0;

  constructor(private readonly calm: boolean) {
    const way = new Kit().box('~#7c7ea0', 7.8, 0.5, 300, [0, FLOOR - 0.28, -130]);
    for (const s of [-1, 1]) way.box('~#63658a', 0.5, 0.75, 300, [s * 4, FLOOR - 0.3, -130]);
    const print = new Kit().cut('^#7f82a6', slab(0.62, 1.15), 0.25, [0, 0, -0.12]);
    this.small = piece(print);
    this.small.position.set(-2.5, FLOOR + 0.2, 4.4);
    this.small.rotation.y = 0.3;
    const note = new Plaque(1.1, 0.6, PALE);
    note.write(['Privacy'], [0.5]);
    note.mesh.position.set(0, 0.5, 0.15);
    this.small.add(note.mesh);
    for (const [x, text] of [[-SIDE, say('Di sempre', 'All time')], [SIDE, say('Del mese', 'This month')]] as const) {
      const post = piece(new Kit().tube('#3a2a22', 0.07, 0.09, 6.4, [Math.sign(x) * 1.5, 0, 0], 6).box('#3a2a22', 3.1, 0.95, 0.12, [0, 5.5, 0]));
      post.position.set(x, FLOOR, -3.4);
      const plate = new Plaque(2.9, 0.85, GOLD);
      plate.write([text], [0.72]);
      plate.mesh.position.set(0, 5.97, 0.09);
      post.add(plate.mesh);
      this.group.add(post);
    }
    this.back.write([say('Indietro', 'Back')], [0.8]);
    const board = piece(new Kit().box('#3a2a22', 1.6, 0.56, 0.08, [0, -0.28, -0.06]));
    this.back.mesh.add(board);
    this.group.add(piece(way), this.stones, this.small, this.back.mesh);
  }
  enter(scene: Object3D, _toad: Toad) {
    this.z = START + (this.calm ? 0 : 3);
    this.speed = 0;
    scene.add(this.group);
  }
  leave() {
    this.group.removeFromParent();
  }

  resize(width: number, height: number) {
    this.width = width;
    this.height = height;
    const { tall } = view(width, height);
    this.camera.aspect = width / height;
    this.camera.fov = (2 * Math.atan(tall / 2 / DISTANCE) * 180) / Math.PI;
    this.camera.updateProjectionMatrix();
  }

  /** Puts everybody up. `name`: yours, if you have one. */
  fill(all: Row[], month: Row[], name: string | null) {
    for (const p of this.plaques) p.dispose();
    this.plaques = [];
    this.mine.mesh.removeFromParent();
    this.stones.traverse((o) => o instanceof Mesh && o.geometry.dispose());
    this.stones.clear();
    this.own = this.stone(new Kit().cut('^#8f92b8', slab(1.8, 2.05), 0.6, [0, 0, -0.3]).box('^#6f7392', 4, 0.4, 1.3, [0, -0.1, 0]), 0, 0);
    // Low, so that the names behind it can be read.
    this.mine.mesh.position.set(0, 0.85, 0.32);
    this.own.scale.setScalar(0.85);
    this.own.add(this.mine.mesh);
    this.label(name);
    for (const [x, rows] of [[-SIDE, all], [SIDE, month]] as const)
      rows.forEach((row, i) => {
        const k = 1 + Math.max(0, 3 - i) * 0.1;
        const kit = new Kit().cut(row.you ? '^#a8894f' : '^#7f82a6', slab(1.5, 3.1 * k), 0.5, [0, 0, -0.25]).box('^#63658a', 3.3, 0.35, 1, [0, -0.1, 0]);
        for (const s of [-1.35, 1.35]) kit.tube('#e8dcc0', 0.07, 0.09, 0.42, [s, 0.2, 0.55], 7).ball('!#ffc062', 0.1, [s, 0.74, 0.55], [0.7, 1.6, 0.7]);
        const stone = this.stone(kit, x, -APART * (i + 1) - 1);
        stone.rotation.z = 0.025 * Math.sin(i * 7 + x);
        const plaque = new Plaque(2.7, 1.5, row.you ? GOLD : PALE);
        this.plaques.push(plaque);
        plaque.write([row.name, figure(row.count), `${row.rank}º`], [0.46, 0.34, 0.2]);
        plaque.mesh.position.set(0, i ? 1.25 : 2.1, 0.27);
        stone.add(plaque.mesh);
        if (!i) {
          const top = crown();
          top.scale.setScalar(1.7);
          top.position.y = 3.1 * k - 0.12;
          stone.add(top);
        }
      });
    this.end = START - APART * Math.max(all.length, month.length, 1);
  }
  private stone(kit: Kit, x: number, z: number) {
    const mesh = piece(kit);
    mesh.frustumCulled = true;
    mesh.position.set(x, FLOOR + 0.2, z);
    this.stones.add(mesh);
    return mesh;
  }
  /** What is on your stone: your name, an invitation, or what you are writing. */
  label(name: string | null, note?: string) {
    this.mine.write(name === null ? [say('Il suo nome', 'Your name'), note ?? say('tocchi e firmi', 'tap and sign')] : [name || ' ', note ?? say('tocchi per cambiarlo', 'tap to change it')], [0.52, 0.22]);
  }

  // ---- Walking -------------------------------------------------------------------------------------------------------
  hold() {
    this.held = true;
    this.speed = 0;
  }
  /** A finger moved this many pixels down the screen. */
  drag(dy: number, dt: number) {
    const far = (-dy / this.height) * 26;
    this.z += far;
    this.speed = far / Math.max(0.008, dt);
  }
  release() {
    this.held = false;
  }
  /** What is under a finger that came and went. */
  find(x: number, y: number): Spot | null {
    const near = (o: Object3D, up: number, size: number) => {
      const v = o.getWorldPosition(new Vector3());
      v.y += up;
      const far = v.distanceTo(this.camera.position);
      v.project(this.camera);
      const unit = (this.height / 2) * (this.camera.projectionMatrix.elements[5]! / far);
      return v.z < 1 && Math.hypot((v.x * 0.5 + 0.5) * this.width - x, (0.5 - v.y * 0.5) * this.height - y) < size * unit;
    };
    if (near(this.back.mesh, -0.9, 1.5)) return 'back';
    if (near(this.small, 0.6, 0.95)) return 'privacy';
    return this.own && near(this.own, 0.9, 1.6) ? 'name' : null;
  }

  update(dt: number, toad: Toad) {
    this.time += dt;
    if (!this.held) {
      this.z += this.speed * dt;
      this.speed *= Math.exp(-dt * 3.2);
      // The road ends; it gives a little.
      const to = Math.min(START, Math.max(this.end, this.z));
      this.z += (to - this.z) * Math.min(1, dt * 7);
    }
    this.close += ((this.writing ? 1 : 0) - this.close) * (this.calm ? 1 : Math.min(1, dt * 6));
    const wide = this.width > this.height;
    const z = this.z + (7.2 - this.z) * this.close;
    this.camera.position.set(0, 2.2 - 1.8 * this.close, z);
    // Close up, the stone is in the upper half: the other belongs to the keyboard.
    this.camera.rotation.set(-0.1 - 0.16 * this.close * (wide ? 0.4 : 1), 0, 0);
    this.camera.updateMatrixWorld();
    // The toad comes along, in his corner.
    const half = Math.tan((this.camera.fov * Math.PI) / 360) * this.camera.aspect;
    const away = wide ? 11.5 : 6.9;
    const size = wide ? 0.8 : 0.72;
    toad.group.visible = this.back.mesh.visible = this.close < 0.5;
    toad.group.scale.setScalar(size);
    toad.group.position.set(Math.min(away * half - 1.15 * size, 6), FLOOR + 0.42, z - away);
    toad.group.rotation.y = -0.25;
    this.back.mesh.position.copy(toad.group.position).add(new Vector3(-0.05, 1.75 * size + 0.3, 0.1));
  }
}
