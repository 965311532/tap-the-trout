// The ranking is a road you walk down: a marble finger for everybody, those of all time on the left, this month's in
// plaster on the right. The first spot is empty. It is for whoever has no name yet.
import { DirectionalLight, Fog, Group, HemisphereLight, Mesh, PCFShadowMap, PerspectiveCamera, Scene, Vector3, type MeshLambertMaterial, type WebGLRenderer } from 'three';
import type { Row } from '../standings';
import { figure, say } from '../story';
import { DISTANCE, view } from '../view';
import { Kit } from './kit';
import { Backdrop, FLOOR, solid, standing } from './matter';
import { Toad } from './people';
import { finger } from './places';
import { Plaque } from './plaque';

const APART = 5.2;
const START = 14;
export type Spot = 'name' | 'post' | 'privacy' | 'back';

export class Avenue {
  readonly scene = new Scene();
  readonly camera = new PerspectiveCamera(50, 1, 0.5, 130);
  private readonly backdrop = new Backdrop();
  private readonly wood: MeshLambertMaterial = solid(standing);
  private readonly stones = new Group();
  private readonly toad: Toad;
  private plaques: Plaque[] = [];
  private readonly mine = new Plaque(3.5, 1.5, '#ffd23f', '#1a1030');
  private own: Mesh | null = null;
  private readonly marks: { at: Vector3; size: number; what: Spot }[] = [];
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

  constructor(renderer: WebGLRenderer, private readonly calm: boolean) {
    renderer.shadowMap.type = PCFShadowMap;
    this.backdrop.paint({ a: '#e8472f', b: '#a81f2a', kind: 0 }, ['#0b5f5a', '#ffd9a0']);
    this.backdrop.paint({ a: '#e8472f', b: '#a81f2a', kind: 0 }, ['#0b5f5a', '#ffd9a0']);
    this.scene.fog = new Fog('#ffd9a0', 26, 80);
    const key = new DirectionalLight('#fff3dc', 3);
    key.position.set(-8, 12, 9);
    key.castShadow = true;
    key.shadow.mapSize.set(1024, 1024);
    Object.assign(key.shadow.camera, { left: -13, right: 13, top: 14, bottom: -12, near: 1, far: 50 });
    key.shadow.camera.updateProjectionMatrix();
    key.shadow.bias = -0.0008;
    key.shadow.normalBias = 0.03;
    this.key = key;
    this.toad = new Toad(this.wood);
    const board = new Plaque(1.7, 0.62, '#fffaf0', '#1a1030');
    this.write(board, [say('Indietro', 'Back')]);
    board.mesh.position.set(0, 2.35, 0);
    board.mesh.scale.setScalar(0.95);
    this.toad.group.add(board.mesh);

    const trees = new Kit();
    for (const s of [-1, 1]) for (const z of [-2, -7]) trees.cone('#0d4a3a', 1.25, 8.5, [s * 6.4, 0.6, z], 10).tube('#4b2412', 0.25, 0.3, 0.8, [s * 6.4, 0, z], 8);
    const wood = new Mesh(trees.done(FLOOR, 9, 10), this.wood);
    wood.position.z = 12;
    // A letter box, for the postcard; and the small print, as small as it likes to be.
    const post = new Kit().tube('#16131c', 0.13, 0.16, 1, [0, 0, 0], 8).box('#d2231a', 1.25, 1.5, 0.8, [0, 1, 0]).ball('#d2231a', 0.63, [0, 2.5, 0], [1, 0.42, 0.64]).box('#16131c', 0.9, 0.14, 0.06, [0, 2.12, 0.4]).box('#fffaf0', 0.7, 0.45, 0.08, [0.1, 2.16, 0.46], [0.3, 0, 0.14]);
    const letterbox = new Mesh(post.done(), this.wood);
    letterbox.position.set(-2.95, FLOOR, 0.6);
    letterbox.rotation.y = 0.35;
    this.put(letterbox, 'post', 1.5, 1.2);
    const small = new Mesh(new Kit().box('#fffaf0', 1.5, 1, 0.25, [0, 0, 0]).done(), this.wood);
    small.position.set(2.95, FLOOR, 0.4);
    small.rotation.y = -0.35;
    const print = new Plaque(1.4, 0.9, '#fffaf0', '#1a1030');
    this.write(print, ['Privacy', say('il cavillo', 'the small print')], [0.4, 0.2]);
    print.mesh.position.set(0, 0.5, 0.135);
    small.add(print.mesh);
    this.put(small, 'privacy', 0.5, 0.95);

    for (const [x, text] of [[-1.95, say('Di sempre', 'All time')], [1.95, say('Del mese', 'This month')]] as const) {
      const pole = new Mesh(new Kit().tube('#16131c', 0.09, 0.09, 8.2, [0, 0, 0], 8).done(), this.wood);
      pole.position.set(x, FLOOR, -4.2);
      const plate = new Plaque(3.5, 1.05, x < 0 ? '#0d55c9' : '#ffd23f', x < 0 ? '#fffaf0' : '#1a1030');
      this.write(plate, [text], [0.55]);
      plate.mesh.position.set(0, 7.9, 0.12);
      pole.add(plate.mesh);
      pole.castShadow = true;
      this.scene.add(pole);
    }
    this.scene.add(this.backdrop.sky, this.backdrop.ground, wood, key, key.target, new HemisphereLight('#ffffff', '#b06a8a', 1.7), this.stones, letterbox, small, this.toad.group);
    for (const mesh of [wood, letterbox, small]) {
      mesh.castShadow = mesh.receiveShadow = true;
      mesh.frustumCulled = false;
    }
    this.mark('name', new Vector3(0, FLOOR + 1.2, 0), 1.7);
  }
  private readonly key: DirectionalLight;
  private put(mesh: Mesh, what: Spot, up: number, size: number) {
    this.mark(what, mesh.position.clone().setY(FLOOR + up), size);
  }
  private mark(what: Spot, at: Vector3, size: number) {
    this.marks.push({ what, at, size });
  }
  private write(plaque: Plaque, lines: string[], share?: number[]) {
    void document.fonts.load('60px Ultra', lines.join('')).finally(() => plaque.write(lines, share));
  }

  /** The sky it shares with the street you came from. */
  heaven(top: string) {
    for (let i = 0; i < 2; i++) this.backdrop.paint({ a: '#e8472f', b: '#a81f2a', kind: 0 }, [top, '#ffd9a0']);
    this.z = START + 5;
    this.speed = 0;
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
    this.stones.traverse((o) => o instanceof Mesh && o.geometry.dispose());
    this.stones.clear();
    // Yours, in front.
    const own = new Kit().box('#ffd23f', 3.9, 2, 1.8, [0, 0.35, 0]).box('#e39a14', 4.3, 0.35, 2.2, [0, 0, 0]).box('#e39a14', 4.2, 0.25, 2.1, [0, 2.35, 0]);
    if (name) finger(own, '#ffd23f', '#d2231a', [0, 2.6, 0], 0.8);
    this.own = this.stone(own, 0, 0);
    this.mine.mesh.position.set(0, 1.35, 0.93);
    this.own.add(this.mine.mesh);
    this.label(name);
    for (const [x, rows, marble] of [[-1.95, all, '#fff6e8'], [1.95, month, '#f3c6b4']] as const)
      rows.forEach((row, i) => {
        const size = Math.max(0.55, 1.25 - i * 0.12);
        const kit = new Kit().box(row.you ? '#ffd23f' : marble, 3.3, 1.9, 1.7, [0, 0.3, 0]).box('#d9b9a0', 3.55, 0.3, 2, [0, 0, 0]).box('#d9b9a0', 3.5, 0.22, 1.95, [0, 2.2, 0]);
        finger(kit, row.you ? '#ffd23f' : marble, i ? '#ef8f7a' : '#d2231a', [0, 2.4, 0], size, 0.06 * Math.sin(i * 5 + x));
        const stone = this.stone(kit, x, -APART * (i + 1) - 1);
        const plaque = new Plaque(3.1, 1.55, row.you ? '#ffd23f' : marble, '#2a1236');
        this.plaques.push(plaque);
        this.write(plaque, [row.name, figure(row.count), `${row.rank}º`], [0.42, 0.34, 0.16]);
        plaque.mesh.position.set(0, 1.26, 0.87);
        stone.add(plaque.mesh);
      });
    this.end = START - APART * Math.max(all.length, month.length, 1);
  }
  private stone(kit: Kit, x: number, z: number) {
    const mesh = new Mesh(kit.done(), this.wood);
    mesh.castShadow = mesh.receiveShadow = true;
    mesh.position.set(x, FLOOR, z);
    this.stones.add(mesh);
    return mesh;
  }
  /** What is on your stone: your name, an invitation, or what you are writing. */
  label(name: string | null, note?: string) {
    this.write(this.mine, name === null ? [say('Il tuo nome', 'Your name'), note ?? say('tocca e scrivi', 'tap and write')] : [name || ' ', note ?? say('tocca per cambiarlo', 'tap to change it')], [0.5, 0.17]);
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
    const v = new Vector3();
    const near = (at: Vector3, size: number) => {
      const far = v.copy(at).distanceTo(this.camera.position);
      v.project(this.camera);
      const unit = (this.height / 2) * (this.camera.projectionMatrix.elements[5]! / far);
      return v.z < 1 && Math.hypot((v.x * 0.5 + 0.5) * this.width - x, (0.5 - v.y * 0.5) * this.height - y) < size * unit;
    };
    if (near(v.clone().copy(this.toad.group.position).setY(FLOOR + 1.3), 1.25)) return 'back';
    return this.marks.find(({ at, size }) => near(at, size))?.what ?? null;
  }
  poke() {
    this.toad.slap();
  }

  /** `up`: how far the camera is still looking at the sky. */
  update(dt: number, up: number) {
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
    this.camera.position.set(0, 2.2 - 1.4 * this.close, z);
    // Close up, the stone is in the upper half: the other belongs to the keyboard.
    this.camera.rotation.set(-0.1 - 0.16 * this.close * (wide ? 0.4 : 1) + 1.25 * up, 0, 0);
    this.camera.updateMatrixWorld();
    this.key.position.set(-8, 12, z - 2);
    this.key.target.position.set(0, 0, z - 13);
    this.backdrop.ground.position.z = 0;
    // The toad comes along, in his corner.
    const half = Math.tan((this.camera.fov * Math.PI) / 360) * this.camera.aspect;
    const back = wide ? 11.5 : 7.6;
    this.toad.group.position.set(Math.min(back * half - 1.15, 6), FLOOR, z - back);
    this.toad.group.rotation.y = -0.25;
    this.toad.group.visible = this.close < 0.5;
    this.toad.update(dt, this.time, false, 0);
  }
}
