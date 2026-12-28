// Everything you see in the scene: camera, light, trout, pool and drops, and how a tap ripples through all of them.
import { Color, DirectionalLight, NeutralToneMapping, PerspectiveCamera, Scene, Vector3, WebGLRenderer, type Group, type Object3D } from 'three';
import type { Night } from './night';
import { Drops } from './drops';
import { createSky, haze, Pool } from './pool';
import { clamp, Motion, type Trick } from './trout/motion';
import { createTrout, createWorn, studio, type Paint } from './trout/trout';
import { SKINS } from './skins';
import { DISTANCE, HOME, homeOnScreen, PITCH, view, type View } from './view';

const FEWER = 0.7;
const between = (a: number, b: number) => a + Math.random() * (b - a);

export interface Spot {
  /** Snout 0, end of the body 1, end of the tail fin 1.1. */
  s: number;
  /** Belly -1, back 1. */
  h: number;
}

export class Stage {
  readonly motion: Motion;
  /** Half the size of the world you can see around the trout. */
  readonly room = { x: 6, y: 4 };
  private readonly renderer: WebGLRenderer;
  private readonly scene = new Scene();
  private readonly camera = new PerspectiveCamera(30, 1, 1, 90);
  private readonly pool: Pool;
  private readonly drops = new Drops();
  private readonly sky = createSky();
  private readonly key = new DirectionalLight('#fff4e6', 2.3);
  private night?: Night;
  private loading?: Promise<void>;
  private readonly trout: Group;
  private readonly rig: ReturnType<typeof createTrout>['rig'];
  private crown?: (skin: number) => void;
  private gold?: Promise<void>;
  private readonly dressed: ReturnType<typeof createTrout>['dressed'];
  private readonly worn = createWorn();
  /** Once the trout can wear skins. */
  private wardrobe: Promise<void> | null = null;
  private view: View = view(1, 1);
  /** How far the scene is raised, in pixels, to be seen above a panel: wanted, and now. */
  raise = 0;
  private raised = 0;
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
  onSplash: (power: number) => void = () => {};
  onDrop: (size: number) => void = () => {};
  private readonly v = new Vector3();

  constructor(private readonly canvas: HTMLCanvasElement, paint: Paint, calm: boolean) {
    this.renderer = new WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    this.renderer.toneMapping = NeutralToneMapping;
    this.scene.environment = studio(this.renderer);
    // What a steep ripple mirrors when it looks past everything else.
    this.scene.background = haze;
    const key = this.key;
    key.position.set(-3.5, 7, 6);
    const { group, rig, dressed } = createTrout(paint);
    this.trout = group;
    this.rig = rig;
    this.dressed = dressed;
    this.pool = new Pool(4);
    this.scene.add(this.sky, key, group, this.pool.mesh, this.drops.mesh);
    this.motion = new Motion(rig);
    this.motion.calm = calm;
    this.motion.onSurface = (entering) => {
      this.splash(entering ? 1 : 1.25);
      if (!entering) return;
      this.onceUnder?.();
      this.onceUnder = null;
    };
    this.motion.onShiver = () => {
      for (let i = 0; i < 5; i++) this.shed(between(1.5, 4));
    };
    this.drops.onLand = (x, z, size, speed) => {
      this.pool.disturb(x, z, 0.05 + size * 1.7, Math.min(0.2, size * speed * 0.16));
      if (size > 0.03) this.onDrop(size);
      if (size > 0.055 && speed > 5 && !this.motion.calm) for (let i = 0; i < 2; i++) this.drops.add(x, this.drops.water + 0.02, z, between(-0.7, 0.7), between(1.4, 2.6), between(-0.5, 0.5), size * 0.36);
    };
  }

  resize(width: number, height: number) {
    this.width = width;
    this.height = height;
    this.view = view(width, height);
    const { across, tall, aim, water } = this.view;
    this.camera.aspect = width / height;
    this.camera.fov = (2 * Math.atan(tall / 2 / DISTANCE) * 180) / Math.PI;
    this.room.x = across / 2;
    this.room.y = tall / 2;
    this.camera.position.set(0, aim + Math.sin(PITCH) * DISTANCE, Math.cos(PITCH) * DISTANCE);
    this.camera.lookAt(0, aim, 0);
    this.camera.setViewOffset(width, height, 0, this.raised, width, height);
    this.camera.updateMatrixWorld();
    this.pool.place(water, 1.2);
    this.drops.water = water;
    this.motion.waterBelow = water;
    // Same place after a small change, such as a phone's address bar folding away.
    if (!this.placed) this.motion.home.set(HOME, 0, 0);
    else if (Math.abs(this.motion.home.x) > Math.max(0.5, this.room.x - 3.75)) this.motion.home.x = HOME * this.motion.facing;
    if (!this.placed) this.motion.jump();
    this.placed = true;
    this.sharpen();
  }

  // ---- What it wears -------------------------------------------------------------------------------------------------

  /** Begin loading a few taps before dusk. A missed download can be retried on the next tap. */
  dusk() {
    this.loading ??= import('./night').then(async ({ Night }) => {
      const night = await Night.load(this.sky, this.key, this.pool, this.motion.calm);
      const copy = this.sky.clone();
      copy.material = night.shader;
      await this.prepare(copy);
      this.night = night;
      night.set(this.worn.uSkin.value);
    }).catch(() => { this.loading = undefined; });
  }

  /** Makes everything ready to be drawn, off the main thread where the browser can: on the screen and in the pool. */
  private async prepare(what: Object3D) {
    // Three checks the current program of each material. Compiling the reflection too soon
    // replaces that program while the screen version may still be linking.
    await this.renderer.compileAsync(what, this.camera, this.scene);
    this.renderer.setRenderTarget(this.pool.mesh.getRenderTarget());
    try {
      return this.renderer.compileAsync(what, this.camera, this.scene);
    } finally {
      this.renderer.setRenderTarget(null);
    }
  }
  ready() {
    return this.prepare(this.scene);
  }

  /** Fetches the skins. Later than the trout, which can do without. */
  dressable(): Promise<void> {
    return (this.wardrobe ??= import('./trout/dress')
      .then(async ({ DRESS, noise }) => {
        const paint = { ...this.worn, uNoise: { value: noise } };
        const { copy, put } = this.dressed(paint, DRESS);
        await this.prepare(copy);
        put();
      })
      .catch((e) => {
        this.wardrobe = null; // no connection: another time
        throw e;
      }));
  }

  /** Puts a skin on: at once, or running from the snout to the tail. */
  async wear(skin: number, slowly = false) {
    if (skin >= 8) void this.crownReady();
    if (skin) this.dusk();
    if (skin || this.wardrobe) await this.dressable();
    const { uSkin, uBefore, uSweep } = this.worn;
    uBefore.value = uSkin.value;
    uSkin.value = skin;
    this.night?.set(skin);
    uSweep.value = slowly && !this.motion.calm ? -0.15 : 2;
    this.drops.dye(SKINS[skin]!.drops);
  }

  private crownReady() {
    return this.gold ??= import('./trout/crown').then(({ coronation }) => {
      this.crown = coronation(this.trout, this.rig);
      this.crown(this.worn.uSkin.value);
    }).catch(() => { this.gold = undefined; });
  }

  /** Draws the trout in each of these skins (-1: only its shadow) into small pictures. */
  async portraits(into: { skin: number; canvas: HTMLCanvasElement }[]) {
    await this.dressable();
    if (into.some(({ skin }) => skin >= 8)) await this.crownReady();
    const { renderer, trout, worn, scene } = this;
    const others = [this.sky, this.pool.mesh, this.drops.mesh];
    const { value: skin } = worn.uSkin;
    const { value: sweep } = worn.uSweep;
    const { background } = scene;
    const booth = new PerspectiveCamera(13, 1, 1, 60);
    booth.position.set(0, 1.2, 30);
    booth.lookAt(0, 0.02, 0);
    for (const o of others) o.visible = false;
    trout.position.set(0, 0, 0);
    trout.scale.set(1, 1, 1);
    trout.rotation.set(0, 0.3, 0);
    scene.background = new Color(document.documentElement.classList.contains('night') ? '#353e69' : '#dcecec');
    worn.uSweep.value = 2;
    const ratio = renderer.getPixelRatio();
    renderer.setScissorTest(true);
    for (const { skin, canvas } of into) {
      const { width, height } = canvas;
      booth.aspect = width / height;
      booth.fov = (2 * Math.atan(3.75 / booth.aspect / 30) * 180) / Math.PI;
      booth.updateProjectionMatrix();
      worn.uSkin.value = skin;
      this.crown?.(skin);
      renderer.setViewport(0, 0, width / ratio, height / ratio);
      renderer.setScissor(0, 0, width / ratio, height / ratio);
      renderer.render(scene, booth);
      canvas.getContext('2d')!.drawImage(this.canvas, 0, this.canvas.height - height, width, height, 0, 0, width, height);
    }
    renderer.setScissorTest(false);
    renderer.setViewport(0, 0, this.width, this.height);
    for (const o of others) o.visible = true;
    scene.background = background;
    [worn.uSkin.value, worn.uSweep.value] = [skin, sweep];
    this.pose();
    this.render();
  }

  private sharpen() {
    const ratio = Math.min(2, window.devicePixelRatio || 1) * this.detail;
    this.renderer.setPixelRatio(ratio);
    this.renderer.setSize(this.width, this.height, false);
    this.pool.resize(this.width * ratio * 0.5, this.height * ratio * 0.5);
  }

  /** What a point of the screen touches, in CSS pixels, with some slack for fingers. */
  find(x: number, y: number, slack: number): Spot | null {
    this.camera.updateMatrixWorld();
    const flat = (v: Vector3) => {
      v.project(this.camera);
      return v.set((v.x * 0.5 + 0.5) * this.width, (0.5 - v.y * 0.5) * this.height, 0);
    };
    const line = this.motion.outline(this.line);
    let best: Spot | null = null;
    let nearest = Infinity;
    for (const o of line) {
      flat(o.axis);
      flat(o.back);
      flat(o.belly);
    }
    for (let i = 0; i < line.length - 1; i++) {
      const a = line[i]!;
      const b = line[i + 1]!;
      const dx = b.axis.x - a.axis.x;
      const dy = b.axis.y - a.axis.y;
      const t = clamp(((x - a.axis.x) * dx + (y - a.axis.y) * dy) / (dx * dx + dy * dy || 1), 0, 1);
      const px = x - a.axis.x - dx * t;
      const py = y - a.axis.y - dy * t;
      const away = Math.hypot(px, py);
      const bx = a.back.x + (b.back.x - a.back.x) * t - (a.axis.x + dx * t);
      const by = a.back.y + (b.back.y - a.back.y) * t - (a.axis.y + dy * t);
      const above = px * bx + py * by > 0;
      const lx = a.belly.x + (b.belly.x - a.belly.x) * t - (a.axis.x + dx * t);
      const ly = a.belly.y + (b.belly.y - a.belly.y) * t - (a.axis.y + dy * t);
      const radius = Math.max(6, above ? Math.hypot(bx, by) : Math.hypot(lx, ly));
      const over = away - radius;
      if (over > slack || over / radius >= nearest) continue;
      nearest = over / radius;
      best = { s: ((i + t) / (line.length - 1)) * 1.115, h: clamp(away / radius, 0, 1) * (above ? 1 : -1) };
    }
    return best;
  }

  /** A finger lands on the trout. */
  tap(spot: Spot, x: number, y: number, power = 1): number {
    const slot = this.motion.press(spot.s, spot.h, power);
    const calm = this.motion.calm;
    const p = this.under(x, y);
    // Water jumps off the wet back over the finger, and a fine spray bursts from under it.
    const o = this.motion.outline(this.line)[Math.min(27, Math.round((spot.s / 1.115) * 28))]!;
    const n = calm ? 2 : Math.round(between(6, 10) * power);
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
    // The shove also reaches the pool below.
    this.pool.disturb(p.x, 0.4, 0.55, 0.035 * power);
    return slot;
  }

  release(slot: number) {
    this.motion.release(slot);
  }

  /** It cannot be touched while it is under water. */
  get submerged() {
    return this.motion.place.y < this.drops.water - 0.35;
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

  /** Under the water here, out of it somewhere else. */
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
    const p = this.onWater(x, y);
    if (p) this.pool.disturb(p.x, p.z, 0.16, 0.09);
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
    const w = this.drops.water;
    this.onSplash(power);
    this.pool.disturb(x, 0, 0.75, 0.5 * power);
    if (this.motion.calm) return;
    for (let i = 0; i < 90; i++) {
      const a = between(0, Math.PI * 2);
      const out = between(0.6, 2.6);
      this.drops.add(x + Math.cos(a) * 0.5, w + 0.05, Math.sin(a) * 0.4, Math.cos(a) * out, between(2.5, 8.2) * power, Math.sin(a) * out * 0.7, between(0.025, 0.1));
    }
  }

  /** The point in the trout's plane behind a point of the screen. */
  private under(x: number, y: number) {
    this.v.set((x / this.width) * 2 - 1, 1 - (y / this.height) * 2, 0.5).unproject(this.camera).sub(this.camera.position);
    const k = (0.45 - this.camera.position.z) / this.v.z;
    return this.v.multiplyScalar(k).add(this.camera.position).clone();
  }

  private onWater(x: number, y: number) {
    this.v.set((x / this.width) * 2 - 1, 1 - (y / this.height) * 2, 0.5).unproject(this.camera).sub(this.camera.position);
    if (this.v.y >= -0.01) return null;
    const k = (this.drops.water - this.camera.position.y) / this.v.y;
    return this.v.multiplyScalar(k).add(this.camera.position).clone();
  }

  /** From the eye to a point of the screen, for the trout to look at. */
  lookAt(x: number, y: number) {
    const o = this.motion.outline(this.line)[4]!;
    o.axis.project(this.camera);
    const ex = (o.axis.x * 0.5 + 0.5) * this.width;
    const ey = (0.5 - o.axis.y * 0.5) * this.height;
    const reach = Math.max(120, Math.min(this.width, this.height) * 0.45);
    this.motion.look = { x: clamp((x - ex) / reach, -1, 1), y: clamp((ey - y) / reach, -1, 1) };
  }

  update(dt: number) {
    const { motion } = this;
    motion.update(dt);
    this.night?.update(dt, this.camera.aspect, motion.excite);
    // Left alone, it still drips.
    this.drip -= dt * (1 + motion.speed * 14);
    if (this.drip < 0) {
      this.drip = between(0.5, 2.3);
      const o = motion.outline(this.line)[Math.floor(between(6, 26))]!;
      if (o.belly.y > this.drops.water) this.drops.add(o.belly.x, o.belly.y, o.belly.z, 0, 0, 0, between(0.028, 0.05));
    }
    this.drops.update(dt);
    this.pool.shade(motion.place.x, 0.1, 0.34 * clamp(1.6 - (motion.place.y - this.drops.water) * 0.22, 0, 1));
    this.pool.update(dt, motion.time);
    const { uSweep, uHeat, uClock } = this.worn;
    if (uSweep.value < 2) uSweep.value += dt * 1.25;
    uHeat.value = motion.excite;
    uClock.value = motion.calm ? 0 : motion.time;
    if (Math.abs(this.raise - this.raised) > 0.5) {
      this.raised += (this.raise - this.raised) * (motion.calm ? 1 : Math.min(1, dt * 9));
      this.camera.setViewOffset(this.width, this.height, 0, this.raised, this.width, this.height);
    }
    this.pose();
  }

  private pose() {
    const { motion } = this;
    this.crown?.(this.worn.uSkin.value);
    this.trout.position.copy(motion.place);
    this.trout.quaternion.copy(motion.turn);
    this.trout.scale.copy(motion.scale);
  }

  render() {
    this.renderer.render(this.scene, this.camera);
  }

  /** How far to raise the scene so that the trout's home is in the middle of what a panel leaves free. */
  above(panel: number) {
    const { y } = homeOnScreen(this.width, this.height);
    return Math.max(0, y - Math.max(90, panel * 0.52));
  }

  /** How often a second it is worth drawing: always while something happens, seldom when nobody is there. A phone in a
   *  hand stays cool that way. */
  get tempo() {
    const { quiet, trick } = this.motion;
    if (quiet < 4 || trick || this.worn.uSweep.value < 2 || Math.abs(this.raise - this.raised) > 0.5) return 60;
    return quiet < 45 ? 30 : 15;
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
