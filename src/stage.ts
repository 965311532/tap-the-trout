// Everything you see: the trout, the place they are in, the toad on his stone, and what happens there.
import { Color, DirectionalLight, Group, HemisphereLight, Mesh, NeutralToneMapping, PerspectiveCamera, Scene, Vector3, WebGLRenderer, type Camera, type Object3D } from 'three';
import { Drops } from './drops';
import { SKINS } from './skins';
import { english, NAMES, type Who } from './story';
import { crown, Evidence, King, Toad, type Thing as Found } from './world/cast';
import { Kit } from './world/kit';
import { Letters } from './world/letters';
import { air, FLOOR, piece } from './world/matter';
import { PLACES, type Place } from './world/places';
import type { Road } from './world/road';
import { Sky } from './world/sky';
import { Veil, Water } from './world/water';
import { Inside } from './trout/inside';
import { clamp, ease, Motion, Spring, type Trick } from './trout/motion';
import { picker } from './trout/touch';
import { Marks } from './trout/marks';
import { createTrout, createWorn, studio, type Paint } from './trout/trout';
import { DISTANCE, HOME, PITCH, view, type View } from './view';

const FEWER = 0.7;
const between = (a: number, b: number) => a + Math.random() * (b - a);
/** Colours of their voices. */
const VOICE: Record<Who, string> = { toad: '#d3e58a', trout: '#eef0ff', king: '#ffb066', mother: '#ffc4ee' };
/** How far away the count hangs in each place. */
const FAR = [-58, -7.6, -28, -10.5, -34, -58];

export interface Spot {
  /** Snout 0, end of the body 1, end of the tail fin 1.1. */
  s: number;
  /** Belly -1, back 1. */
  h: number;
}
/** What answers a finger, besides the trout. */
export type Thing = 'count' | 'toad' | 'lantern';
/** What has already happened, for whoever comes back. */
export type Past = { window: boolean; dark: boolean; fire: boolean; out: boolean; crown: boolean };

export class Stage {
  readonly motion: Motion;
  readonly marks = new Marks();
  readonly renderer: WebGLRenderer;
  private readonly room = { x: 6, y: 4 };
  private readonly scene = new Scene();
  private readonly camera = new PerspectiveCamera(30, 1, 0.5, 200);
  private readonly sky = new Sky();
  private readonly water = new Water();
  private readonly veil = new Veil();
  private readonly drops = new Drops();
  private readonly letters = new Letters();
  private readonly key = new DirectionalLight('#ffffff', 2);
  private readonly fill = new HemisphereLight('#ffffff', '#ffffff', 1);
  private readonly toad = new Toad();
  private readonly king = new King();
  private readonly ledge: Mesh;
  private readonly evidence = new Evidence();
  private readonly trout: Group;
  private readonly inside = new Inside();
  private readonly crown = crown();
  private readonly flying = crown();
  private readonly touch: ReturnType<typeof picker>;
  private readonly dressed: ReturnType<typeof createTrout>['dressed'];
  private readonly worn = createWorn();
  /** Once the trout can wear skins. */
  private wardrobe: Promise<void> | null = null;
  private set: Mesh | null = null;
  place = 0;

  private view: View = view(1, 1);
  private readonly line = Array.from({ length: 29 }, () => ({ axis: new Vector3(), back: new Vector3(), belly: new Vector3() }));
  private width = 1;
  private height = 1;
  private detail = 1;
  private placed = false;
  /** Seconds a frame takes, lately; what it was before the last cut; and whether cutting is over. */
  private pace = 1 / 60;
  private before = 0;
  private frames = 0;
  private settled = false;
  private drip = 0;
  private number = '';
  /** What is going on: each thing for its own time. */
  private acts: { t: number; long: number; run: (k: number) => void }[] = [];
  private candles = 1;
  private lit = 0;
  /** How brightly somebody shines inside her, and whether he has a fire. */
  private glow = 0;
  private blaze = 0;
  quiet = false;

  // The camera, and how it is pushed about.
  private readonly sway = [new Spring(0.5, 0.9), new Spring(1.3, 0.5)];
  private shake = 0;
  private readonly lean = { x: 0, y: 0 };
  private road: Road | null = null;
  private diving = false;

  onSplash: (power: number) => void = () => {};
  onDrop: (size: number) => void = () => {};
  /** They have arrived. */
  onPlace: (place: Place) => void = () => {};
  private readonly v = new Vector3();
  private readonly w = new Vector3();

  constructor(canvas: HTMLCanvasElement, paint: Paint, private readonly calm: boolean) {
    this.renderer = new WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    this.renderer.toneMapping = NeutralToneMapping;
    // Asking each program how it went makes the page wait for the phone's graphics, one program after another.
    this.renderer.debug.checkShaderErrors = import.meta.env.DEV;
    const { group, rig, dressed } = createTrout(paint, studio(this.renderer), this.marks, this.inside);
    this.trout = group;
    this.touch = picker(group, rig);
    this.dressed = dressed;
    this.crown.scale.setScalar(1.3);
    this.crown.visible = this.flying.visible = false;
    group.add(this.crown);
    // The stone he comes to stand on.
    const rock = new Kit();
    for (const [x, y, z, r] of [[0, -0.45, 0, 1.1], [0.85, -0.55, 0.25, 0.7], [-0.8, -0.6, 0.1, 0.6]] as const) rock.ball('^#6f7392', r, [x, y, z], [1.05, 0.62, 0.9]);
    this.ledge = piece(rock);
    this.ledge.visible = false;
    this.water.without(this.letters.mesh, this.letters.smoke, this.veil.mesh, this.drops.mesh);
    this.letters.calm = calm;
    this.scene.add(this.sky.dome, this.sky.disc, this.water.mesh, this.veil.mesh, this.key, this.fill, group, this.drops.mesh, this.letters.mesh, this.letters.smoke, this.toad.group, this.ledge, this.king.group, this.evidence.group, this.flying);
    this.drops.water = FLOOR;
    this.motion = new Motion(rig);
    this.motion.calm = calm;
    this.motion.waterBelow = FLOOR;
    this.motion.onSurface = (entering) => {
      this.splash(entering ? 1 : 1.25);
      if (!entering) return;
      this.onceUnder?.();
      this.onceUnder = null;
    };
    this.motion.onBounce = (power) => this.splash(power);
    this.motion.onShiver = () => {
      for (let i = 0; i < 5; i++) this.shed(between(1.5, 4));
    };
    this.drops.onLand = (x, z, size, speed) => {
      this.water.disturb(x, z, size * 2.2, Math.min(0.05, size * speed * 0.07));
      if (size > 0.03) this.onDrop(size);
    };
  }

  resize(width: number, height: number) {
    this.width = width;
    this.height = height;
    this.view = view(width, height);
    const { across, tall, aim } = this.view;
    this.camera.aspect = width / height;
    this.camera.fov = (2 * Math.atan(tall / 2 / DISTANCE) * 180) / Math.PI;
    this.room.x = across / 2;
    this.room.y = tall / 2;
    this.camera.setViewOffset(width, height, 0, 0, width, height);
    this.frame(0);
    this.motion.edge = this.room.x - 0.85;
    this.motion.ceiling = aim + this.room.y - 1;
    // Same place after a small change, such as a phone's address bar folding away.
    if (!this.placed) this.motion.home.set(HOME, 0, 0);
    else if (Math.abs(this.motion.home.x) > Math.max(0.5, this.room.x - 3.75)) this.motion.home.x = HOME * this.motion.facing;
    if (!this.placed) this.motion.jump();
    this.placed = true;
    const tallish = width < height;
    const stand = (o: Object3D, x: number, y: number, size: number) => {
      const p = this.onFloor(width * x, height * y);
      if (p) o.position.set(p.x, FLOOR, p.z);
      o.scale.setScalar(size);
    };
    // The toad has the right-hand corner; what he finds, and the king, the left.
    stand(this.toad.group, tallish ? 0.79 : 0.87, tallish ? 0.9 : 0.93, tallish ? 0.9 : 0.66);
    stand(this.ledge, tallish ? 0.2 : 0.13, tallish ? 0.9 : 0.93, tallish ? 0.72 : 0.6);
    stand(this.evidence.group, tallish ? 0.24 : 0.14, tallish ? 0.9 : 0.93, tallish ? 0.78 : 0.56);
    this.toad.group.rotation.y = -0.3;
    this.ledge.rotation.y = 0.3;
    this.road?.resize(width, height);
    this.hang();
    this.sharpen();
  }

  // ---- The place -----------------------------------------------------------------------------------------------------

  /** Puts them somewhere, with everything that has already happened. */
  open(place: number, past: Past) {
    this.arrive(place);
    this.lit = air.uLit.value = past.window ? 1 : 0;
    if (past.dark) {
      this.glow = this.inside.uniform.value.x = 1;
      if (place === 2) this.candles = air.uCandles.value = 0;
    }
    if (past.fire) this.blaze = this.inside.uniform.value.z = 1;
    if (past.out) {
      this.ledge.visible = !past.crown;
      this.crown.visible = past.crown;
      if (!past.crown) {
        this.glow = this.inside.uniform.value.x = 0;
        this.king.group.visible = true;
        this.stand();
      }
    }
  }
  private arrive(index: number) {
    const place = PLACES[index]!;
    this.place = index;
    if (this.set) {
      this.scene.remove(this.set);
      this.set.geometry.dispose();
    }
    const kit = new Kit();
    place.build(kit);
    this.set = piece(kit);
    this.scene.add(this.set);
    this.candles = air.uCandles.value = 1;
    this.evidence.show(null);
    this.ledge.visible = false;
    this.paint(place);
    this.letters.paint(place.ink, place.deep);
    this.hang();
    this.onPlace(place);
  }
  private paint(place: Place) {
    const [colour, x, y, z] = place.moon;
    air.uMoon.value.set(colour);
    air.uMoonAt.value.set(x, y, z).normalize();
    air.uAbove.value.set(place.above);
    air.uBelow.value.set(place.below);
    air.uFog.value.set(place.fog);
    air.uThick.value.set(place.thick[0], place.thick[1], 0, 0);
    this.water.paint(place.deep);
    this.sky.paint(place.high, place.shine, ...place.night, place.disc);
    // She is always lit a little better than the stones.
    this.key.color.set(colour).lerp(this.tint.set('#ffffff'), 0.45);
    this.key.position.set(x * 6 - 1.5, 7, 7);
    this.key.intensity = 2.5;
    this.fill.color.set(place.above).lerp(this.tint, 0.3);
    this.fill.groundColor.set(place.below);
    this.fill.intensity = 2.3;
  }
  private readonly tint = new Color();
  get here() {
    return PLACES[this.place]!;
  }

  /** Down through the black water and up in the next place. */
  travel(to: number, past?: Past) {
    if (this.diving) return;
    this.diving = true;
    this.hush();
    this.motion.perform('dive', true);
    this.cover(0.35, () => {
      if (past) this.open(to, past);
      else this.arrive(to);
      this.motion.jump();
    }, () => (this.diving = false));
  }
  /** The water closes over the eye, something changes, and it opens again. */
  private cover(after: number, change: () => void, done: () => void = () => {}) {
    const down = this.calm ? 0.25 : 0.55;
    const long = after + down + 0.12 + down;
    let changed = false;
    this.act(long, (k) => {
      const t = k * long - after;
      const over = t < down ? ease(0, down, t) : 1 - ease(down + 0.12, down * 2 + 0.12, t);
      if (!changed && t >= down) {
        changed = true;
        change();
      }
      this.veil.set(k === 1 ? 0 : over, this.tint.set(this.road ? '#101a45' : this.here.fog), this.width / this.height);
      if (k === 1) done();
    });
  }
  private act(long: number, run: (k: number) => void) {
    this.acts.push({ t: 0, long, run });
  }
  private later(seconds: number, run: () => void) {
    this.act(seconds, (k) => k === 1 && run());
  }
  /** While it is going on, nobody says anything. */
  get travelling() {
    return this.diving;
  }

  // ---- What happens --------------------------------------------------------------------------------------------------

  ring(much = 1.5) {
    this.sky.beat(much);
    this.water.disturb(0, -3, 1, 0.1);
  }
  window() {
    this.lit = 1;
  }
  /** From the inside. */
  knock(power = 1) {
    this.motion.knock(0.42 + between(-0.03, 0.03), this.calm ? 0.4 : power);
    // For an instant he can be seen.
    this.inside.uniform.value.x = this.glow + 0.8 * power;
    this.water.disturb(this.motion.place.x, 0, 0.5, 0.05 * power);
  }
  show(thing: Found) {
    this.evidence.show(thing);
    this.water.disturb(this.evidence.group.position.x, this.evidence.group.position.z, 0.5, 0.12);
  }
  /** The candles go out, and she does not. */
  dark() {
    this.candles = 0;
    this.glow = 1;
  }
  fire() {
    this.blaze = 1;
  }

  private mouth(into: Vector3) {
    return into.copy(this.motion.outline(this.line)[0]!.axis);
  }
  private stand() {
    this.king.group.position.copy(this.ledge.position).y += 0.14;
    this.king.group.rotation.set(0, 0.42, 0);
    this.king.group.scale.copy(this.ledge.scale).multiplyScalar(1.12);
  }
  /** She brings him up. */
  out() {
    this.ledge.visible = true;
    const inside = this.inside.uniform.value;
    const from = new Vector3();
    const size = this.ledge.scale.x * 1.12;
    this.act(0.7, (k) => {
      inside.w = ease(0, 1, k);
      if (k < 1) return this.motion.knock(0.42 - 0.34 * k, 0.5);
      this.glow = inside.x = inside.w = 0;
      this.motion.press(0.1, 0.5, 1.6);
      this.shake = this.calm ? 0 : 0.7;
      this.mouth(from);
      this.king.group.visible = true;
      const way = this.motion.facing;
      for (let i = 0; i < 40; i++) this.drops.add(from.x, from.y, from.z + 0.2, -way * between(1, 7), between(0, 6), between(-1, 3), between(0.03, 0.1));
      this.act(this.calm ? 0.01 : 1.15, (j) => {
        const { group } = this.king;
        this.stand();
        if (j < 1) {
          // Head over heels, high over the water, and never out of the picture.
          const spin = (1 - ease(0, 1, j)) * 6.28;
          group.scale.setScalar(size * (0.35 + 0.65 * ease(0, 0.6, j)));
          const half = 1.3 * group.scale.x;
          const to = this.v.copy(group.position).setY(group.position.y + half);
          const top = this.w.set(from.x * 0.1, from.y + 7.5, 1);
          group.position.copy(from).multiplyScalar((1 - j) ** 2).addScaledVector(top, 2 * j * (1 - j)).addScaledVector(to, j * j);
          group.position.x += Math.sin(spin) * half;
          group.position.y -= Math.cos(spin) * half;
          group.rotation.z = spin;
          return;
        }
        this.water.disturb(group.position.x, group.position.z + 0.6, 0.8, 0.2);
        this.onSplash(0.5);
      });
    });
  }
  /** He gives her the crown and goes back in. */
  abdicate() {
    const from = new Vector3();
    const to = new Vector3();
    this.act(this.calm ? 0.01 : 0.9, (k) => {
      if (!this.flying.visible) {
        this.king.crown.getWorldPosition(from);
        this.king.crown.visible = false;
        this.flying.visible = true;
      }
      to.copy(this.motion.outline(this.line)[5]!.back);
      this.flying.position.lerpVectors(from, to, ease(0, 1, k)).y += 5 * k * (1 - k);
      this.flying.scale.setScalar(this.ledge.scale.x + (1.3 - this.ledge.scale.x) * k);
      this.flying.rotation.set(0, 0, k * 6.28);
      if (k < 1) return;
      this.flying.visible = false;
      this.crown.visible = true;
      this.motion.press(0.12, 1, 0.5);
    });
    this.later(1.5, () => {
      const { group } = this.king;
      this.stand();
      from.copy(group.position);
      const size = group.scale.x;
      this.act(this.calm ? 0.01 : 0.95, (k) => {
        this.mouth(to);
        group.position.lerpVectors(from, to, ease(0, 1, k)).y += 7 * k * (1 - k);
        group.scale.setScalar(size * (1 - 0.8 * ease(0.35, 1, k)));
        group.rotation.z = 1.6 * ease(0.3, 1, k);
        if (k < 1) return;
        group.visible = this.ledge.visible = false;
        this.king.crown.visible = true;
        this.glow = 1;
        // Down he goes.
        const inside = this.inside.uniform.value;
        this.act(0.6, (j) => {
          inside.w = 1 - j;
          this.motion.knock(0.08 + 0.34 * j, 0.5);
        });
      });
    });
  }

  // ---- What she wears ------------------------------------------------------------------------------------------------

  /** Makes everything ready to be drawn, off the main thread where the browser can. */
  ready() {
    return Promise.all([this.renderer.compileAsync(this.scene, this.camera), this.touch.prepare(this.renderer)]);
  }
  /** The mirror draws everything with programs of its own. The trout does not wait for them: the water clears later. */
  reflect() {
    this.renderer.setRenderTarget(this.water.mesh.getRenderTarget());
    this.renderer.compile(this.scene, this.camera);
    this.renderer.setRenderTarget(null);
    const programs = [...this.renderer.info.programs!] as unknown as { isReady(): boolean }[];
    const wait = () => void (programs.every((p) => p.isReady()) ? (this.water.clear = true) : setTimeout(wait, 30));
    wait();
  }

  /** Fetches the skins. Later than the trout, which can do without. */
  dressable(): Promise<void> {
    return (this.wardrobe ??= import('./trout/dress')
      .then(async ({ DRESS, noise }) => {
        const paint = { ...this.worn, uNoise: { value: noise } };
        const { copy, put } = this.dressed(paint, DRESS);
        await this.renderer.compileAsync(copy as Object3D, this.camera, this.scene);
        put();
      })
      .catch((e) => {
        this.wardrobe = null; // no connection: another time
        throw e;
      }));
  }

  /** Puts a skin on: at once, or running from the snout to the tail. */
  async wear(skin: number, slowly = false) {
    if (skin || this.wardrobe) await this.dressable();
    const { uSkin, uBefore, uSweep } = this.worn;
    uBefore.value = uSkin.value;
    uSkin.value = skin;
    uSweep.value = slowly && !this.calm ? -0.15 : 2;
    this.drops.dye(SKINS[skin]!.drops);
  }

  // ---- Words ---------------------------------------------------------------------------------------------------------

  /** The count, on the face of whatever hangs there. */
  count(text: string) {
    this.number = text;
    this.hang();
  }
  private hang() {
    const wide = this.width > this.height;
    const far = FAR[this.place]!;
    const at = this.at(0.5, wide ? 0.155 : 0.16, far);
    const unit = (DISTANCE - far) / DISTANCE;
    const r = (wide ? this.room.y * 0.26 : Math.min(this.room.x * 0.56, this.room.y * 0.27)) * unit;
    this.sky.disc.position.copy(at);
    this.sky.disc.scale.setScalar(r);
    const { disc, ink } = this.here;
    const room = { moon: 1.6, bell: 1.28, rose: 1.12, shield: 1.3, well: 1.6, sun: 1.6 }[disc];
    at.z += r * (disc === 'bell' ? 1.2 : 0.2);
    if (disc === 'bell') at.y -= r * 0.12;
    if (this.number) this.letters.number(this.number, at, r * room, r * 1.05, ink);
  }

  /** Somebody says something. */
  speak(who: Who, text: string, seconds: number) {
    const wide = this.width > this.height;
    const at = this.at(0.5, wide ? 0.355 : 0.385, -0.9);
    this.letters.say(NAMES[who][english ? 1 : 0], text, at, this.room.x * (wide ? 1.3 : 1.84), wide ? 0.5 : 0.98, VOICE[who], wide ? 1 : 2);
    if (who === 'toad') this.toad.speak(seconds * 0.7);
    else if (who === 'king') this.king.speak(seconds * 0.7);
    else if (who === 'trout') this.motion.press(0.03, 0, 0.16);
  }
  hush() {
    this.letters.hush();
  }
  get talking() {
    return this.letters.talking;
  }

  // ---- Touch ---------------------------------------------------------------------------------------------------------

  find(x: number, y: number): Promise<Spot | null> {
    return this.touch.find(this.renderer, this.camera, x, y, FLOOR);
  }

  /** What else is under a finger. */
  thing(x: number, y: number): Thing | null {
    const near = (p: Vector3, size: number) => {
      const v = this.v.copy(p);
      const far = v.distanceTo(this.camera.position);
      v.project(this.camera);
      const unit = (this.height / 2) * (this.camera.projectionMatrix.elements[5]! / far);
      return Math.hypot((v.x * 0.5 + 0.5) * this.width - x, (0.5 - v.y * 0.5) * this.height - y) < size * unit;
    };
    const size = this.toad.group.scale.x;
    if (near(this.toad.light, 0.62 * size)) return 'lantern';
    if (near(this.w.copy(this.toad.group.position).setY(FLOOR + 0.9 * size), 1.15 * size)) return 'toad';
    return near(this.sky.disc.position, this.sky.disc.scale.x * 1.15) ? 'count' : null;
  }
  poke(thing: Thing) {
    if (thing === 'toad') this.toad.poke();
    else if (thing === 'lantern') this.toad.touch();
  }

  /** A finger lands on the trout. */
  tap(spot: Spot, x: number, y: number, power = 1) {
    this.motion.release(this.motion.press(spot.s, spot.h, power));
    const calm = this.calm;
    const p = this.under(x, y);
    // Water jumps off the wet back over the finger, and a fine spray bursts from under it.
    const o = this.motion.outline(this.line)[Math.min(27, Math.round((spot.s / 1.115) * 28))]!;
    const n = calm ? 2 : Math.round(between(4, 8) * power);
    for (let i = 0; i < n; i++) {
      const from = spot.h > -0.35 ? o.back : p;
      const lean = between(-1, 1);
      const fast = between(3.2, 7) * (0.7 + 0.3 * power);
      this.drops.add(from.x + lean * 0.35, from.y, from.z + between(0, 0.3), lean * fast * 0.62, fast * (1 - 0.35 * Math.abs(lean)), between(-0.6, 2.2), i < 3 ? between(0.045, 0.075) : between(0.02, 0.04));
    }
    for (let i = 0; i < n; i++) {
      const a = between(0, Math.PI * 2);
      const fast = between(3, 7);
      this.drops.add(p.x + Math.cos(a) * 0.2, p.y + Math.sin(a) * 0.2, p.z + 0.1, Math.cos(a) * fast, Math.sin(a) * fast + 1.5, between(0.5, 3), between(0.012, 0.026));
    }
    this.sky.beat(0.16);
    if (calm) return;
    this.water.disturb(p.x, 0.2, 0.45, 0.07 * power);
    this.sway[1]!.kick(0.09 * power, 0.1);
  }

  grab(spot: Spot, x: number, y: number) {
    const p = this.under(x, y);
    const slot = this.motion.press(spot.s, spot.h, 0.45);
    this.motion.grab(slot, p.x, p.y);
  }
  drag(x: number, y: number) {
    const p = this.under(x, y);
    this.motion.drag(p.x, p.y);
  }
  letGo(vx: number, vy: number) {
    const unit = this.view.unit;
    this.motion.letGo(vx / unit, -vy / unit);
    if (!this.calm && Math.hypot(vx, vy) > 5 * unit) for (let i = 0; i < 9; i++) this.shed(between(1, 5));
  }

  /** It cannot be touched while it is under water. */
  get submerged() {
    return this.diving || this.motion.place.y < FLOOR - 0.35;
  }

  /** Where on the screen a place of the trout is. */
  screenOf(spot: Spot) {
    const o = this.motion.outline(this.line)[Math.min(28, Math.round((spot.s / 1.115) * 28))]!;
    const v = this.v.copy(o.axis).lerp(spot.h > 0 ? o.back : o.belly, Math.abs(spot.h)).project(this.camera);
    return { x: (v.x * 0.5 + 0.5) * this.width, y: (0.5 - v.y * 0.5) * this.height };
  }

  /** Swims to another place on the screen, at least this many pixels away. */
  moveOn(least = 0) {
    const { home } = this.motion;
    const wide = Math.max(0.15, this.room.x - 3.75);
    const [low, high] = this.view.range as [number, number];
    const unit = this.width / 2 / this.room.x;
    const far = Math.max(least / unit, (high - low) * 0.4);
    let best = { x: home.x, y: home.y, away: -1 };
    for (let i = 0; i < 12; i++) {
      // Told to go far, it may go a little higher and lower than it usually floats.
      const x = HOME * Math.sign(this.motion.facing) + between(-wide, wide);
      const y = between(least ? low - 0.4 : low, least ? high + 0.9 : high);
      const away = Math.hypot(x - home.x, y - home.y);
      if (away > best.away) best = { x, y, away };
      if (away >= far) break;
    }
    // It turns round when it goes the other way, and sometimes just because.
    if (Math.abs(best.x - home.x) > 1.2) this.motion.facing = best.x < home.x ? 1 : -1;
    else if (Math.random() < 0.4) this.motion.facing *= -1;
    home.set(best.x, best.y, 0);
  }

  /** Into the water here, out of it somewhere else. */
  dive() {
    this.motion.perform('dive', true);
    this.onceUnder = () => {
      this.moveOn(140);
      this.motion.jump();
    };
  }
  private onceUnder: (() => void) | null = null;

  /** A touch on the water beside it. */
  ripple(x: number, y: number) {
    const p = this.onFloor(x, y);
    if (p && p.z > -40) this.water.disturb(p.x, p.z, 0.25, 0.12);
  }

  perform(name: Trick) {
    if (this.calm) return;
    this.motion.perform(name);
    for (let i = 0; i < 18; i++) this.shed(between(2, 5.5));
  }

  /** Water flung off the whole body. */
  private shed(fast: number) {
    const o = this.motion.outline(this.line)[Math.floor(between(1, 27))]!;
    const p = this.v.copy(o.belly).lerp(o.back, Math.random());
    const a = between(0, Math.PI);
    this.drops.add(p.x, p.y, p.z + 0.3, Math.cos(a) * fast * 0.8, Math.sin(a) * fast, between(-1, 2), between(0.02, 0.07));
  }

  private splash(power: number) {
    const x = this.motion.place.x;
    this.onSplash(power);
    this.water.disturb(x, 0, 0.9, 0.34 * power);
    if (this.calm) return;
    this.shake = Math.max(this.shake, 0.22 * power);
    for (let i = 0; i < 60; i++) {
      const a = between(0, Math.PI * 2);
      const out = between(0.6, 2.6);
      this.drops.add(x + Math.cos(a) * 0.5, FLOOR + 0.05, Math.sin(a) * 0.4, Math.cos(a) * out, between(2.5, 8) * power, Math.sin(a) * out * 0.7, between(0.025, 0.09));
    }
  }

  // ---- The camera ----------------------------------------------------------------------------------------------------

  /** The point this deep in the scene behind a point of the screen, given as parts of its size, with the camera at rest. */
  private at(fx: number, fy: number, z: number) {
    const { aim, tall, across } = this.view;
    const y = (0.5 - fy) * tall, x = (fx - 0.5) * across;
    const ray = new Vector3(x, y * Math.cos(PITCH) - Math.sin(PITCH) * DISTANCE, -y * Math.sin(PITCH) - Math.cos(PITCH) * DISTANCE);
    const eye = new Vector3(0, aim + Math.sin(PITCH) * DISTANCE, Math.cos(PITCH) * DISTANCE);
    return eye.addScaledVector(ray, (z - eye.z) / ray.z);
  }
  private ray(x: number, y: number) {
    return this.v.set((x / this.width) * 2 - 1, 1 - (y / this.height) * 2, 0.5).unproject(this.camera).sub(this.camera.position);
  }
  /** The point in the trout's plane behind a point of the screen. */
  private under(x: number, y: number) {
    const ray = this.ray(x, y);
    return ray.multiplyScalar((0.45 - this.camera.position.z) / ray.z).add(this.camera.position).clone();
  }
  private onFloor(x: number, y: number) {
    const ray = this.ray(x, y);
    if (ray.y >= -0.01) return null;
    return ray.multiplyScalar((FLOOR - this.camera.position.y) / ray.y).add(this.camera.position).clone();
  }

  /** From the eye to a point of the screen, for the trout to look at. */
  lookAt(x: number, y: number) {
    const o = this.motion.outline(this.line)[4]!;
    o.axis.project(this.camera);
    const ex = (o.axis.x * 0.5 + 0.5) * this.width;
    const ey = (0.5 - o.axis.y * 0.5) * this.height;
    const reach = Math.max(120, Math.min(this.width, this.height) * 0.45);
    this.motion.look = { x: clamp((x - ex) / reach, -1, 1), y: clamp((ey - y) / reach, -1, 1) };
    this.lean.x = (x / this.width) * 2 - 1;
    this.lean.y = (y / this.height) * 2 - 1;
  }

  private frame(dt: number) {
    const { aim } = this.view;
    const [yaw, back] = this.sway as [Spring, Spring];
    const calm = this.calm || !dt;
    if (!calm) {
      // Springs, in steps they can take.
      for (let i = 0, n = Math.ceil(dt * 100); i < n; i++) {
        yaw.step(dt / n, this.lean.x * 0.02 + 0.018 * Math.sin(this.motion.time * 0.21));
        back.step(dt / n);
      }
      this.shake = Math.max(0, this.shake - dt * 1.5);
    }
    const tremble = calm ? 0 : this.shake ** 2 * 0.35;
    const t = this.motion?.time ?? 0;
    const far = DISTANCE + back.x;
    const a = yaw.x;
    this.camera.position.set(Math.sin(a) * far * Math.cos(PITCH) + tremble * Math.sin(t * 71), aim + Math.sin(PITCH) * far + tremble * Math.sin(t * 83), Math.cos(a) * far * Math.cos(PITCH));
    this.camera.lookAt(0, aim, 0);
    this.camera.updateMatrixWorld();
  }

  // ---- The road where everybody has a stone ----------------------------------------------------------------------------

  /** Under the water and out of it on the road; null to come back. */
  visit(road: Road | null) {
    if (this.diving) return;
    this.diving = true;
    this.hush();
    road?.resize(this.width, this.height);
    this.cover(0, () => {
      this.road?.leave();
      this.road = road;
      const away = !!road;
      for (const o of [this.set!, this.trout, this.letters.mesh, this.drops.mesh]) o.visible = !away;
      this.evidence.group.visible = this.ledge.visible = this.king.group.visible = false;
      if (road) {
        road.enter(this.scene, this.toad);
        this.paint(road.look);
      } else {
        this.paint(this.here);
        this.water.mesh.position.z = -35;
        this.resize(this.width, this.height);
      }
    }, () => (this.diving = false));
  }
  get away() {
    return !!this.road;
  }
  get busy() {
    return this.diving;
  }

  // ---- Time ----------------------------------------------------------------------------------------------------------

  update(dt: number) {
    const { motion } = this;
    motion.update(dt);
    const { time } = motion;
    air.uTime.value = this.calm ? 0 : time;
    for (const act of [...this.acts]) {
      act.t += dt;
      const k = Math.min(1, act.t / act.long);
      if (k === 1) this.acts.splice(this.acts.indexOf(act), 1);
      act.run(k);
    }
    this.water.update(dt);
    this.sky.update(dt, time);
    this.toad.update(dt, time);
    // The lamps: his lantern, the fire of the place, and she herself.
    const soft = (now: number, to: number, fast: number) => now + (to - now) * (this.calm ? 1 : Math.min(1, dt * fast));
    air.uLit.value = soft(air.uLit.value, this.lit, 2.2);
    air.uCandles.value = soft(air.uCandles.value, this.candles, 5);
    const flicker = this.calm ? 1 : 0.92 + 0.06 * Math.sin(time * 9) + 0.04 * Math.sin(time * 23);
    const [lantern, fire, belly] = air.uLamp.value as [typeof air.uLamp.value[0], typeof air.uLamp.value[0], typeof air.uLamp.value[0]];
    const [warm, hot, heart] = air.uGlow.value as [Color, Color, Color];
    const size = this.toad.group.scale.x;
    lantern.set(this.toad.light.x, this.toad.light.y, this.toad.light.z + 0.6 * size, 7.5 * size);
    warm.set('#ff9c40').multiplyScalar((this.quiet ? 0.5 : 2.6) * flicker);
    if (this.road) {
      hot.setScalar(0);
      heart.setScalar(0);
      this.road.update(dt, this.toad);
      this.water.mesh.position.z = this.road.camera.position.z - 40;
      return;
    }
    const look = this.here.fire;
    if (look) {
      fire.set(look[1], look[2], look[3], look[4]);
      hot.set(look[0]).multiplyScalar(2.4 * flicker * (0.08 + 0.92 * air.uCandles.value));
    } else hot.setScalar(0);
    const inside = this.inside.uniform.value;
    inside.x = soft(inside.x, this.glow, this.glow > inside.x ? 2 : 5);
    inside.z = soft(inside.z, this.blaze, 1);
    inside.y = time;
    belly.set(motion.place.x, motion.place.y - 0.3, motion.place.z + 0.8, 11);
    heart.set('#ff8a30').multiplyScalar(1.5 * inside.x * flicker);

    // Left alone, it still drips.
    this.drip -= dt * (1 + motion.speed * 14);
    if (this.drip < 0) {
      this.drip = between(0.5, 2.3);
      const o = motion.outline(this.line)[Math.floor(between(6, 26))]!;
      if (o.belly.y > FLOOR) this.drops.add(o.belly.x, o.belly.y, o.belly.z, 0, 0, 0, between(0.028, 0.05));
    }
    this.drops.update(dt);
    this.king.update(dt, time);
    this.evidence.update(dt, time);
    // Thrown, she takes a few letters along. They come back.
    const { flight } = motion;
    if (flight && !this.calm) this.letters.knock(motion.place, flight);
    this.letters.update(dt);
    const { uSweep, uHeat, uClock } = this.worn;
    if (uSweep.value < 2) uSweep.value += dt * 1.25;
    uHeat.value = motion.excite;
    uClock.value = this.calm ? 0 : time;
    this.trout.position.copy(motion.place);
    this.trout.quaternion.copy(motion.turn);
    this.trout.scale.copy(motion.scale);
    motion.seat(this.crown, 0.44);
    this.frame(dt);
  }

  render() {
    this.renderer.render(this.scene, (this.road?.camera ?? this.camera) as Camera);
  }

  private sharpen() {
    const ratio = Math.min(2, window.devicePixelRatio || 1) * this.detail;
    this.renderer.setPixelRatio(ratio);
    this.renderer.setSize(this.width, this.height, false);
    // Still water forgives a softer picture.
    this.water.resize(this.width * ratio * 0.45, this.height * ratio * 0.45);
  }

  /** How often a second it is worth drawing: always while something happens, less when nobody is there. A phone in a hand
   *  stays cool that way. */
  get tempo() {
    const { quiet, trick } = this.motion;
    return quiet < 5 || trick || this.worn.uSweep.value < 2 || this.acts.length || this.road ? 60 : 30;
  }

  /**
   * Draws fewer pixels when the device cannot keep up, looking about once a second. If that makes no difference the
   * pixels come back: a phone saving its battery holds every page to 30 frames a second, whatever it draws.
   */
  keepUp(dt: number) {
    if (dt > 0.25 || this.settled) return;
    this.pace += (dt - this.pace) * 0.05;
    if (++this.frames < 45) return;
    this.frames = 0;
    if (this.before) {
      this.settled = this.pace > this.before * 0.9;
      this.before = 0;
      if (!this.settled) return;
      this.detail /= FEWER;
    } else if (this.pace > 1 / 48 && this.detail > 0.5) {
      this.before = this.pace;
      this.detail *= FEWER;
    } else return;
    this.sharpen();
  }
}
