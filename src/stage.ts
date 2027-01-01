// Everything you see on the way: the trout, the street she is slapped down, who stands there, and the camera that follows.
import { Color, DirectionalLight, Fog, Group, HemisphereLight, Mesh, MeshLambertMaterial, NeutralToneMapping, PCFShadowMap, PerspectiveCamera, Scene, Vector3, WebGLRenderer, type Object3D } from 'three';
import { Drops } from './drops';
import { SKINS } from './skins';
import { Letters } from './world/letters';
import { Backdrop, FLOOR, ring, rings, solid, standing } from './world/matter';
import { hatter } from './world/hats';
import { Kit } from './world/kit';
import { pensioner, Toad } from './world/people';
import { finger, PLACES, Setting } from './world/places';
import { Plaque } from './world/plaque';
import type { Avenue } from './world/avenue';
import { clamp, ease, Motion, Spring, type Trick } from './trout/motion';
import { picker } from './trout/touch';
import { Marks } from './trout/marks';
import { createTrout, createWorn, studio, type Paint } from './trout/trout';
import { DISTANCE, HOME, PITCH, view, type View } from './view';

const FEWER = 0.7;
/** How far one slap sends her down the street. */
const STEP = 0.55;
/** Seconds the last act of a place takes. */
const ACT = 1.7;
const between = (a: number, b: number) => a + Math.random() * (b - a);

export interface Spot {
  /** Snout 0, end of the body 1, end of the tail fin 1.1. */
  s: number;
  /** Belly -1, back 1. */
  h: number;
}
/** Things that answer a finger, besides the trout. */
export type Thing = 'count' | 'toad' | 'radio' | 'old' | 'local';
type Stop = { place: number; round: number; left: number };

export class Stage {
  readonly motion: Motion;
  readonly marks = new Marks();
  /** Half the size of the world you can see around the trout. */
  readonly room = { x: 6, y: 4 };
  readonly renderer: WebGLRenderer;
  private readonly scene = new Scene();
  private readonly camera = new PerspectiveCamera(30, 1, 0.5, 130);
  private readonly backdrop = new Backdrop();
  private readonly drops = new Drops();
  private readonly letters = new Letters();
  private readonly key = new DirectionalLight('#ffffff', 3);
  private readonly fill = new HemisphereLight('#ffffff', '#ffffff', 1);
  private readonly fog = new Fog('#ffffff', 26, 78);
  private readonly trout: Group;
  private readonly touch: ReturnType<typeof picker>;
  private readonly hat: ReturnType<typeof hatter>;
  private readonly dressed: ReturnType<typeof createTrout>['dressed'];
  private readonly worn = createWorn();
  /** Once the trout can wear skins. */
  private wardrobe: Promise<void> | null = null;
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
  private odd = false;
  private drip = 0;

  // The way.
  private here!: Setting;
  private was: Setting | null = null;
  private next: { stop: Stop; setting: Setting } | null = null;
  private stop: Stop = { place: 0, round: 0, left: 50 };
  private front = 1e4;
  private act: { t: number; from: number; to: Stop } | null = null;
  private goal = 0;
  private travel = 0;
  private readonly folk: ReturnType<typeof pensioner>[] = [];
  private crowd = 0;
  private readonly toad: Toad;
  private readonly rival = new Group();
  private readonly sign = new Plaque(3, 1.3, '#fffaf0', '#d2231a');
  private rivalLeft = 0;
  private fallen = -1;
  private number = '';
  private beat = 0;
  quiet = false;

  // The camera: how it is pushed about, and how far it has looked up on its way to the avenue.
  private readonly sway = [new Spring(1.1, 0.5), new Spring(1.3, 0.45), new Spring(1.6, 0.42)];
  private shake = 0;
  private readonly lean = { x: 0, y: 0 };
  private up = 0;
  private avenue: Avenue | null = null;
  private going: Avenue | null = null;

  onSplash: (power: number) => void = () => {};
  onDrop: (size: number) => void = () => {};
  onLetter: (size: number, speed: number) => void = () => {};
  onHit: (place: number) => void = () => {};
  onArrive: (place: number) => void = () => {};
  onHat: () => void = () => {};
  onSmash: (speed: number) => void = () => {};
  private readonly v = new Vector3();
  private readonly w = new Vector3();

  constructor(private readonly canvas: HTMLCanvasElement, paint: Paint, private readonly calm: boolean) {
    this.renderer = new WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    this.renderer.toneMapping = NeutralToneMapping;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = PCFShadowMap;
    this.scene.fog = this.fog;
    const { key } = this;
    key.position.set(-5.5, 13, 3);
    key.target.position.set(0, 0, -6);
    key.castShadow = true;
    key.shadow.mapSize.set(1536, 1536);
    Object.assign(key.shadow.camera, { left: -15, right: 15, top: 15, bottom: -14, near: 1, far: 46 });
    key.shadow.camera.updateProjectionMatrix();
    key.shadow.bias = -0.0008;
    key.shadow.normalBias = 0.03;
    const { group, rig, dressed } = createTrout(paint, studio(this.renderer), this.marks);
    this.trout = group;
    this.touch = picker(group, rig);
    this.hat = hatter(group, rig);

    this.dressed = dressed;
    const wood = solid(standing);
    this.toad = new Toad(wood);
    for (let i = 0; i < 5; i++) {
      const old = pensioner(i, wood);
      old.group.visible = false;
      this.folk.push(old);
      this.scene.add(old.group);
    }
    this.monument(wood);
    this.drops.mesh.castShadow = false;
    this.letters.calm = calm;
    this.scene.add(this.backdrop.sky, this.backdrop.ground, key, key.target, this.fill, group, this.drops.mesh, this.letters.mesh, this.toad.group, this.rival);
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
    this.motion.onBounce = (power) => {
      this.splash(power);
      this.onSmash(power);
    };
    this.motion.onShiver = () => {
      for (let i = 0; i < 5; i++) this.shed(between(1.5, 4));
    };
    this.drops.onLand = (x, z, size, speed) => {
      if (size > 0.05) ring(x, z, Math.min(0.05, size * speed * 0.05));
      if (size > 0.03) this.onDrop(size);
    };
    this.letters.onLand = (size, speed) => this.onLetter(size, speed);
  }

  private monument(wood: MeshLambertMaterial) {
    const base = new Mesh(new Kit().box('#fffaf0', 3.4, 1.9, 2, [0, 0.35, 0]).box('#e9dcc0', 3.8, 0.35, 2.4, [0, 0, 0]).box('#e9dcc0', 3.7, 0.25, 2.3, [0, 2.25, 0]).done(), wood);
    const hand = new Mesh(finger(new Kit(), '#fff1dc', '#ffd23f', [0, 2.5, 0], 1.15).done(), wood);
    for (const mesh of [base, hand]) {
      mesh.castShadow = mesh.receiveShadow = true;
      mesh.frustumCulled = false;
    }
    this.sign.mesh.position.set(0, 1.3, 1.02);
    this.rival.add(base, hand, this.sign.mesh);
    this.rival.visible = false;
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
    const floor = this.onFloor(width * (width < height ? 0.83 : 0.77), height * (width < height ? 0.93 : 0.95));
    if (floor) this.toad.group.position.set(floor.x, FLOOR, floor.z);
    this.toad.group.rotation.y = -0.35;
    this.avenue?.resize(width, height);
    this.going?.resize(width, height);
    if (this.number) this.count(this.number);
    this.sharpen();
  }

  // ---- The way -------------------------------------------------------------------------------------------------------

  /** The first place, standing when the curtain goes up. */
  open(stop: Stop) {
    this.stop = stop;
    this.here = new Setting(PLACES[stop.place]!);
    this.here.front(1e4, true);
    this.scene.add(this.here.root);
    for (let i = 0; i < 2; i++) this.backdrop.paint(...this.colours(stop));
    this.light(stop, 1);
    this.front = 1e4;
  }
  private colours({ place, round }: Stop) {
    const { floor, sky } = PLACES[place]!;
    // Every other time round it is night, and every third somebody has been at the colours.
    const at = (c: string, by: [number, number, number]) => `#${new Color(c).offsetHSL(...by).getHexString()}`;
    const change: [number, number, number] = round % 3 === 1 ? [0.02, -0.05, -0.2] : round % 3 === 2 ? [0.42, 0.05, 0] : [0, 0, 0];
    return [{ ...floor, a: at(floor.a, change), b: at(floor.b, change) }, [at(sky[0], change), at(sky[1], change)]] as const as [typeof floor, typeof sky];
  }
  private light(stop: Stop, k: number) {
    const [key, power, shade, fill] = PLACES[stop.place]!.light;
    const night = stop.round % 3 === 1 ? 0.72 : 1;
    this.key.color.lerp(this.tint.set(key), k);
    this.key.intensity += (power * night - this.key.intensity) * k;
    // What the sun does not reach is not grey: it is the colour of the shade.
    this.fill.color.lerp(this.tint.set(shade), k);
    this.fill.groundColor.lerp(this.tint.set(shade), k);
    this.fill.intensity += (fill - this.fill.intensity) * k;
  }
  private readonly tint = new Color();
  get ink() {
    return PLACES[this.stop.place]!.ink;
  }
  get tune() {
    return PLACES[this.stop.place]!.tune;
  }

  /** One slap further. */
  advance(left: number) {
    this.stop.left = left;
    this.goal += STEP;
  }
  /** Gets the next place ready before it is wanted. */
  prepare(stop: Stop) {
    if (this.next?.stop.place === stop.place || this.act) return;
    const setting = new Setting(PLACES[stop.place]!);
    setting.front(0, true);
    setting.root.visible = false;
    this.scene.add(setting.root);
    this.next = { stop, setting };
  }
  /** The last act, and on. */
  leave(to: Stop) {
    if (this.act) return;
    this.prepare(to);
    this.act = { t: 0, from: this.here.act.mesh.position.z, to };
  }
  get leaving() {
    return !!this.act;
  }

  private street(dt: number) {
    const { time } = this.motion;
    const k = this.calm ? 1 : 1 - Math.exp(-dt * 4.5);
    const moved = (this.goal - this.travel) * k;
    this.travel += moved;
    this.backdrop.travel = this.travel;
    this.here.scroll(this.travel);
    this.was?.scroll(this.travel);
    this.letters.update(dt, moved, 9);

    const { act, here } = this;
    if (act) {
      act.t = Math.min(1, act.t + dt / ACT);
      here.act.play(this.calm ? 0 : act.t, act.from);
      if (act.t >= here.act.hit) this.strike();
    } else {
      // It comes closer with every slap.
      const near = 1 - clamp(this.stop.left * STEP, 0, 62) / 62;
      const to = -11 - 62 * (1 - near);
      here.act.mesh.position.z += (to - here.act.mesh.position.z) * (this.calm ? 1 : Math.min(1, dt * 4));
      here.act.approach(near, time);
    }
    if (this.front < 400) {
      this.front += dt * (this.calm ? 1e4 : 24 + this.front * 1.1);
      this.backdrop.front = this.front;
      this.here.front(this.front, true);
      this.was?.front(this.front, false);
      if (this.front > 120 && this.was) {
        this.was.dispose();
        this.was = null;
      }
      this.light(this.stop, Math.min(1, dt * 5));
    }
    this.backdrop.haze(this.fog.color, clamp((this.front - 20) / 30, 0, 1));
    for (const person of [this.here.local, this.was?.local]) {
      if (!person) continue;
      person.group.rotation.y = -0.45;
      person.update(dt, time);
    }
    this.folk.forEach((old, i) => {
      const on = i < this.crowd;
      const { position } = old.group;
      if (on && !old.group.visible) {
        old.group.visible = true;
        position.set(-3 - i * 0.9, FLOOR, -40);
      }
      if (!on) return;
      // They fall behind when she goes fast, and come trotting after.
      position.z += moved * 0.5;
      const to = -3.9 - i * 1.55;
      const step = clamp((to - position.z) * 2.2, -9, 26) * dt;
      position.z += step;
      if (Math.abs(step) > dt * 1.2) old.jump(2.6);
      old.group.rotation.y = 0.55 + 0.1 * i;
      old.update(dt, time);
    });
    this.beat = Math.max(0, this.beat - dt * 4);
    this.toad.update(dt, time, this.quiet, this.beat);
    this.passing(dt);
  }

  /** The last act hits her, and the new place runs out from under her. */
  private strike() {
    const { act } = this;
    if (!act) return;
    const { noise } = this.here.act;
    this.letters.hush(this.motion.place);
    this.shake = 1;
    ring(0, 0, 1.7);
    this.letters.nudge();
    this.onHit(this.stop.place);
    if (!this.calm) this.letters.shout(noise, this.v.set(0, 1.2, 1.5), this.ink[0], Math.min(1.7, (this.room.x * 1.7) / (noise.length * 0.72)));
    if (this.was) this.was.dispose();
    this.was = this.here;
    this.here = this.next!.setting;
    this.here.root.visible = true;
    this.next = null;
    this.stop = act.to;
    // The piece that struck goes flat with its place, but finishes its turn first.
    const old = this.was;
    const play = old.act;
    const finish = { t: act.t };
    this.ending = (dt) => {
      finish.t = Math.min(1, finish.t + dt / ACT);
      play.play(finish.t, act.from);
      if (finish.t >= 1) this.ending = null;
    };
    this.act = null;
    this.front = 0;
    this.backdrop.paint(...this.colours(act.to));
    this.letters.paint(this.ink[0]);
    for (let i = 0; i < 3; i++) this.sway[i]!.kick(between(-0.5, 0.5), 0.1);
    this.motion.perform(this.calm ? 'hop' : 'dive', true);
    this.onArrive(act.to.place);
  }
  private ending: ((dt: number) => void) | null = null;

  /** How many old men have come to watch. */
  watchers(n: number) {
    this.crowd = Math.min(this.folk.length, n);
  }

  // ---- Whoever is ahead ----------------------------------------------------------------------------------------------

  /** The monument of the next one on the board, this many slaps away. */
  ahead(who: { name: string; left: number } | null) {
    if (this.fallen >= 0) return;
    if (!who) {
      this.rival.visible = false;
      return;
    }
    if (!this.rival.visible) this.rival.position.z = -66;
    this.rival.visible = true;
    this.rivalLeft = who.left;
    if (this.named !== who.name) {
      this.named = who.name;
      void document.fonts.load('60px Ultra', who.name).finally(() => this.sign.write([who.name]));
    }
  }
  private named = '';
  /** She has passed it. Down it goes. */
  overtake() {
    if (!this.rival.visible || this.fallen >= 0) return;
    this.fallen = 0;
  }
  private passing(dt: number) {
    if (!this.rival.visible) return;
    const { rival } = this;
    const to = -8.5 - clamp(this.rivalLeft * STEP, 0, 56);
    if (this.fallen < 0) {
      rival.position.z += (to - rival.position.z) * Math.min(1, dt * 4);
      // Far away it stands by the road; it has to get out of the way of nobody.
      rival.position.x = 2.4;
      rival.position.y = FLOOR;
      rival.rotation.set(0, -0.28, 0);
      return;
    }
    this.fallen += dt;
    rival.rotation.set(-1.45 * ease(0, 0.55, this.fallen) ** 2, -0.28, 0.2 * ease(0, 0.5, this.fallen));
    rival.position.y = FLOOR - 4 * ease(0.9, 1.6, this.fallen);
    if (this.fallen > 1.7) {
      this.fallen = -1;
      rival.visible = false;
      this.named = '';
    }
  }

  // ---- What she wears ------------------------------------------------------------------------------------------------

  /** Makes everything ready to be drawn, off the main thread where the browser can. */
  ready() {
    return Promise.all([this.renderer.compileAsync(this.scene, this.camera), this.touch.prepare(this.renderer)]);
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
    uSweep.value = slowly && !this.motion.calm ? -0.15 : 2;
    this.drops.dye(SKINS[skin]!.drops);
  }
  /** The hat of the day, out of the sky or already on. */
  crown(hat: number, falling: boolean) {
    this.hat.wear(hat, falling && !this.calm);
  }

  // ---- Words ---------------------------------------------------------------------------------------------------------

  /** Where the count hangs: big, in the sky. */
  count(text: string) {
    this.number = text;
    const wide = this.width > this.height;
    const at = this.at(0.5, wide ? 0.13 : 0.165, -3.5);
    const unit = this.room.x * ((DISTANCE + 3.5) / DISTANCE);
    this.letters.number(text, at, unit * (wide ? 0.7 : 1.66), wide ? this.room.y * 0.62 : Math.min(3.9, this.room.y * 0.66), this.ink[0]);
  }

  /** Somebody says something. Returns how many seconds it takes to read. */
  speak(who: 't' | 'p' | 'l' | 'toad', text: string) {
    const wide = this.width > this.height;
    const at = this.at(0.5, wide ? 0.315 : 0.395, -0.6);
    const mouth = this.w;
    if (who === 't') mouth.copy(this.motion.outline(this.line)[1]!.axis);
    else if (who === 'toad') {
      mouth.copy(this.toad.group.position).y += 1.6;
      this.toad.slap();
    } else {
      const person = who === 'p' ? this.folk[Math.floor(Math.random() * Math.max(1, this.crowd))]! : this.here.local;
      mouth.copy(person.group.position).y += 3;
      person.speak();
    }
    const colour = who === 't' ? this.ink[1] : who === 'l' ? this.ink[2] : who === 'p' ? this.ink[2] : this.ink[1];
    return this.letters.say(text, mouth, at, this.room.x * (wide ? 1.5 : 1.8), wide ? 0.85 : 1.15, colour, wide ? 2 : 3);
  }
  /** Letters left standing until the first slap. */
  hush(blast = false) {
    this.letters.hush(blast ? this.motion.place : undefined);
  }
  noise(text: string, x: number, y: number) {
    if (!this.calm) this.letters.shout(text, this.under(x, y), this.ink[0], 0.62);
  }

  // ---- Touch ---------------------------------------------------------------------------------------------------------

  find(x: number, y: number): Promise<Spot | null> {
    return this.touch.find(this.renderer, this.camera, x, y, FLOOR);
  }

  /** What else is under a finger. */
  thing(x: number, y: number): Thing | null {
    const near = (p: Vector3, up: number, size: number) => {
      const v = this.v.copy(p);
      v.y += up;
      const far = v.distanceTo(this.camera.position);
      v.project(this.camera);
      const unit = (this.height / 2) * (this.camera.projectionMatrix.elements[5]! / far);
      return Math.hypot((v.x * 0.5 + 0.5) * this.width - x, (0.5 - v.y * 0.5) * this.height - y) < size * unit;
    };
    const toad = this.toad.group.position;
    if (near(toad, 1.45, 0.62)) return 'toad';
    if (near(toad, 0.45, 0.75)) return 'radio';
    for (const old of this.folk) if (old.group.visible && near(old.group.position, 1.9, 1.1)) return 'old';
    if (near(this.here.local.group.position, 1.9, 1.3)) return 'local';
    return y < this.height * 0.27 && Math.abs(x - this.width / 2) < this.width * (this.width > this.height ? 0.25 : 0.5) ? 'count' : null;
  }
  poke(thing: Thing) {
    if (thing === 'toad') this.toad.slap();
    else if (thing === 'radio') this.toad.tune();
    else if (thing === 'local') this.here.local.jump(6);
    else if (thing === 'old') for (const old of this.folk) old.jump(between(4, 7));
  }

  /** A finger lands on the trout. */
  tap(spot: Spot, x: number, y: number, power = 1) {
    this.motion.release(this.motion.press(spot.s, spot.h, power));
    const calm = this.motion.calm;
    const p = this.under(x, y);
    // Water jumps off the wet back over the finger, and a fine spray bursts from under it.
    const o = this.motion.outline(this.line)[Math.min(27, Math.round((spot.s / 1.115) * 28))]!;
    const n = calm ? 2 : Math.round(between(5, 9) * power);
    for (let i = 0; i < n; i++) {
      const from = spot.h > -0.35 ? o.back : p;
      const lean = between(-1, 1);
      const fast = between(3.2, 7.6) * (0.7 + 0.3 * power);
      this.drops.add(from.x + lean * 0.35, from.y, from.z + between(0, 0.3), lean * fast * 0.62, fast * (1 - 0.35 * Math.abs(lean)), between(-0.6, 2.2), i < 3 ? between(0.05, 0.085) : between(0.02, 0.045));
    }
    for (let i = 0; i < n; i++) {
      const a = between(0, Math.PI * 2);
      const fast = between(3.5, 8);
      this.drops.add(p.x + Math.cos(a) * 0.2, p.y + Math.sin(a) * 0.2, p.z + 0.1, Math.cos(a) * fast, Math.sin(a) * fast + 1.5, between(0.5, 3), between(0.012, 0.028));
    }
    this.beat = 1;
    if (calm) return;
    // The whole street feels it.
    ring(p.x, 0, 0.13 * power);
    this.letters.nudge();
    this.sway[0]!.kick(-0.05 * clamp(p.x / 3, -1, 1), 0.1);
    this.sway[2]!.kick(0.16 * power, 0.1);
    for (const old of this.folk) if (Math.random() < 0.3) old.jump(between(1.5, 3.5));
    if (Math.random() < 0.3) this.here.local.jump(between(1.5, 3.5));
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
    if (!this.motion.calm && Math.hypot(vx, vy) > 5 * unit) for (let i = 0; i < 9; i++) this.shed(between(1, 5));
  }

  /** It cannot be touched while it is under the ground. */
  get submerged() {
    return this.motion.place.y < FLOOR - 0.35;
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
      const x = HOME * Math.sign(this.motion.facing) + between(-wide, wide);
      const y = between(low, high);
      const away = Math.hypot(x - home.x, y - home.y);
      if (away > best.away) best = { x, y, away };
      if (away >= far) break;
    }
    // It turns round when it goes the other way, and sometimes just because.
    if (Math.abs(best.x - home.x) > 1.2) this.motion.facing = best.x < home.x ? 1 : -1;
    else if (Math.random() < 0.4) this.motion.facing *= -1;
    home.set(best.x, best.y, 0);
  }

  /** Into the ground here, out of it somewhere else. */
  dive() {
    this.motion.perform('dive', true);
    this.onceUnder = () => {
      this.moveOn(140);
      this.motion.jump();
    };
  }
  private onceUnder: (() => void) | null = null;

  /** A touch on the ground beside it. */
  ripple(x: number, y: number) {
    const p = this.onFloor(x, y);
    if (p && p.z > -40) ring(p.x, p.z, 0.22);
  }

  perform(name: Trick) {
    if (this.motion.calm) return;
    this.motion.perform(name);
    for (let i = 0; i < 26; i++) this.shed(between(2, 5.5));
  }

  /** Water flung off the whole body. */
  private shed(fast: number) {
    const o = this.motion.outline(this.line)[Math.floor(between(1, 27))]!;
    const p = this.v.copy(o.belly).lerp(o.back, Math.random());
    const a = between(0, Math.PI);
    this.drops.add(p.x, p.y, p.z + 0.3, Math.cos(a) * fast * 0.8, Math.sin(a) * fast, between(-1, 2), between(0.02, 0.075));
  }

  private splash(power: number) {
    const x = this.motion.place.x;
    this.onSplash(power);
    ring(x, 0, 0.7 * power);
    if (this.motion.calm) return;
    this.shake = Math.max(this.shake, 0.3 * power);
    for (let i = 0; i < 70; i++) {
      const a = between(0, Math.PI * 2);
      const out = between(0.6, 2.6);
      this.drops.add(x + Math.cos(a) * 0.5, FLOOR + 0.05, Math.sin(a) * 0.4, Math.cos(a) * out, between(2.5, 8.2) * power, Math.sin(a) * out * 0.7, between(0.025, 0.1));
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
    const [yaw, roll, back] = this.sway as [Spring, Spring, Spring];
    const calm = this.calm || !dt;
    if (!calm) {
      // Springs, in steps they can take.
      for (let i = 0, n = Math.ceil(dt * 100); i < n; i++) {
        yaw.step(dt / n, this.lean.x * 0.035 + 0.025 * Math.sin(this.motion.time * 0.31));
        roll.step(dt / n);
        back.step(dt / n, 0.9 * clamp((this.goal - this.travel) / 6, 0, 1));
      }
      this.shake = Math.max(0, this.shake - dt * 1.5);
    }
    const tremble = calm ? 0 : this.shake ** 2 * 0.4;
    const t = this.motion?.time ?? 0;
    const far = DISTANCE + back.x;
    const a = yaw.x;
    this.camera.position.set(Math.sin(a) * far * Math.cos(PITCH) + tremble * Math.sin(t * 71), aim + Math.sin(PITCH) * far + tremble * Math.sin(t * 83), Math.cos(a) * far * Math.cos(PITCH));
    this.camera.up.set(Math.sin(roll.x * 0.12), 1, 0);
    this.camera.lookAt(0, aim, 0);
    // Up into the sky, where one street becomes the other.
    this.camera.rotateX(1.25 * ease(0, 1, this.up));
    this.camera.updateMatrixWorld();
  }

  /** Looks up, and down again on the avenue; null to come back. */
  visit(avenue: Avenue | null) {
    this.going = avenue;
    if (avenue) {
      avenue.resize(this.width, this.height);
      avenue.heaven(this.colours(this.stop)[1][0]);
    }
  }
  get away() {
    return !!(this.avenue || this.going);
  }

  // ---- Time ----------------------------------------------------------------------------------------------------------

  update(dt: number) {
    if (this.going !== this.avenue || this.up > 0) {
      const leaving = this.going !== this.avenue;
      this.up = clamp(this.up + (leaving ? 1 : -1) * dt * (this.calm ? 1e3 : 2.6), 0, 1);
      if (leaving && this.up === 1) this.avenue = this.going;
    }
    if (this.avenue) {
      this.avenue.update(dt, ease(0, 1, this.up));
      return;
    }
    const { motion } = this;
    motion.update(dt);
    rings(dt);
    // Left alone, it still drips.
    this.drip -= dt * (1 + motion.speed * 14);
    if (this.drip < 0) {
      this.drip = between(0.5, 2.3);
      const o = motion.outline(this.line)[Math.floor(between(6, 26))]!;
      if (o.belly.y > FLOOR) this.drops.add(o.belly.x, o.belly.y, o.belly.z, 0, 0, 0, between(0.028, 0.05));
    }
    this.drops.update(dt);
    this.ending?.(dt);
    this.street(dt);
    if (this.hat.update(dt)) {
      this.onHat();
      this.motion.press(0.12, 1, 1.1);
      ring(motion.place.x, 0, 0.5);
      this.shake = 0.5;
    }
    // Thrown, she takes the alphabet with her.
    const { flight } = motion;
    if (flight && !this.calm) this.letters.knock(motion.place, flight);
    const { uSweep, uHeat, uClock } = this.worn;
    if (uSweep.value < 2) uSweep.value += dt * 1.25;
    uHeat.value = motion.excite;
    uClock.value = motion.calm ? 0 : motion.time;
    this.trout.position.copy(motion.place);
    this.trout.quaternion.copy(motion.turn);
    this.trout.scale.copy(motion.scale);
    this.frame(dt);
  }

  render() {
    // A phone that had to give up pixels draws the shadows every other time as well.
    this.odd = !this.odd;
    this.renderer.shadowMap.autoUpdate = this.odd || this.detail === 1;
    if (this.avenue) this.renderer.render(this.avenue.scene, this.avenue.camera);
    else this.renderer.render(this.scene, this.camera);
  }

  /** What you see right now, to send to somebody. */
  picture() {
    const shown = this.avenue;
    this.avenue = null;
    const { up } = this;
    this.up = 0;
    this.frame(0);
    this.render();
    const copy = document.createElement('canvas');
    copy.width = this.canvas.width;
    copy.height = this.canvas.height;
    copy.getContext('2d')!.drawImage(this.canvas, 0, 0);
    this.avenue = shown;
    this.up = up;
    this.render();
    return copy;
  }

  private sharpen() {
    const ratio = Math.min(2, window.devicePixelRatio || 1) * this.detail;
    this.renderer.setPixelRatio(ratio);
    this.renderer.setSize(this.width, this.height, false);
  }

  /** How often a second it is worth drawing: always while something happens, less when nobody is there. A phone in a hand
   *  stays cool that way. */
  get tempo() {
    const { quiet, trick } = this.motion;
    if (this.up > 0 || this.going) return 60;
    return quiet < 5 || trick || this.worn.uSweep.value < 2 || this.act || this.front < 400 ? 60 : 30;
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
