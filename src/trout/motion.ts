// How the trout moves. A hit is a push at one place of a floating, elastic body: it moves and turns as a whole, bends in
// the ways a free beam bends, dents under the finger, and sends a ripple of flesh towards both ends. Fins, jaw, gill
// covers and eyes hang on that with springs of their own. On top of it the trout swims, breathes, looks and has moods.
// Units: the trout is LENGTH long. Its own axes: x from snout to tail, y up, z to its left. Angles in radians.
import { Euler, Quaternion, Vector3, type Object3D } from 'three';
import { profile } from './mesh';
import { DENTS, FIN_SLOTS, FROM, LENGTH, NODES, type Rig } from './rig';
import { FINS, SNOUT, TAIL } from './shape';

const TAU = Math.PI * 2;
export const clamp = (x: number, a: number, b: number) => Math.max(a, Math.min(b, x));
export const ease = (a: number, b: number, x: number) => {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};
const bell = (d: number, wide: number) => Math.exp(-((d / wide) ** 2));
/** Never quite reaches the limit, however hard it is pushed. */
const soft = (x: number, limit: number) => x / Math.sqrt(1 + (x / limit) ** 2);

export class Spring {
  x = 0;
  v = 0;
  constructor(
    readonly hz: number,
    readonly damping: number,
  ) {}
  step(dt: number, target = 0) {
    const w = TAU * this.hz;
    this.v += (w * w * (target - this.x) - 2 * this.damping * w * this.v) * dt;
    this.x += this.v * dt;
  }
  /** A push that would carry it about `reach` away. Part of the way is covered at once, so the next frame shows it. */
  kick(reach: number, now = 0.3) {
    this.x += reach * now;
    this.v += reach * TAU * this.hz * (1 - now * 0.5);
  }
}

/** Bending shapes of a free beam, 1 at the snout, and their slopes along the body. */
const MODES = [
  [4.73, 0.9825],
  [7.853, 1.0008],
  [10.996, 0.99997],
].map(([b, k]) => ({
  at: (s: number) => 0.5 * (Math.cosh(b! * s) + Math.cos(b! * s) - k! * (Math.sinh(b! * s) + Math.sin(b! * s))),
  slope: (s: number) => 0.5 * b! * (Math.sinh(b! * s) - Math.sin(b! * s) - k! * (Math.cosh(b! * s) + Math.cos(b! * s))),
}));
const S = Array.from({ length: NODES }, (_, i) => i / (NODES - 1));
const SLOPES = MODES.map((m) => S.map(m.slope));
const GAP = LENGTH / (NODES - 1);
export const PIVOT = FROM + LENGTH / 2;

/** How each fin answers: speed and damping at the root and at the tip, and how much the water drags it. */
const FIN_FEEL = [
  [5.2, 0.18, 3.6, 0.15, 0.15],
  [7, 0.18, 5, 0.16, 0.12],
  [3.6, 0.16, 2.7, 0.14, 0.12],
  [5, 0.18, 3.5, 0.15, 0.15],
  [4.4, 0.2, 3.2, 0.16, 0.18],
  [3.9, 0.18, 2.8, 0.15, 0.22],
] as const;
const finRoots = FINS.map((fin) => {
  const mid = fin.root[Math.floor(fin.root.length / 2)]!;
  const tip = fin.tip[Math.floor(fin.tip.length / 2)]!;
  return {
    s: (mid[0] - SNOUT) / (TAIL - SNOUT),
    // The middle of the ray feels the water.
    out: new Vector3((tip[0] - mid[0]) / 200, -((tip[1] + mid[1]) / 2 - 163) / 100, (tip[2] + mid[2]) / 200),
    bend: new Vector3(...fin.bend).normalize(),
  };
});

export type Trick = 'hop' | 'roll' | 'flip' | 'dive';
const TRICK_TIME: Record<Trick, number> = { hop: 0.75, roll: 0.95, flip: 1.15, dive: 2.1 };

interface Dent {
  spring: Spring;
  x: number;
  y: number;
  side: number;
  held: number;
  on: boolean;
}

export class Motion {
  /** Where the middle of the body is, how it is turned, and how squashed. */
  readonly place = new Vector3();
  readonly turn = new Quaternion();
  readonly scale = new Vector3(1, 1, 1);
  /** Where it wants to be. */
  readonly home = new Vector3();
  /** 1 when it looks to the left of the screen, -1 to the right. */
  facing = 1;
  /** 0 asleep on its feet, 1 frantic. */
  excite = 0;
  /** Less of everything, for people who asked for less motion. */
  calm = false;
  time = 0;
  /** Seconds since the last tap. */
  quiet = 0;
  sleepy = 0;
  /** Had enough: it dozes whatever you do. */
  tired = false;
  /** From the eye towards the pointer, about -1…1 each way, or null when there is none. */
  look: { x: number; y: number } | null = null;
  trick: { name: Trick; t: number; spin: number } | null = null;
  /** Called when the body crosses the surface during a dive: entering or leaving. */
  onSurface: ((entering: boolean) => void) | null = null;
  onShiver: () => void = () => {};
  /** Height of the pool under the middle of the body when it is at home. */
  waterBelow = -2.4;

  private readonly travel = [new Spring(0.62, 0.92), new Spring(0.62, 0.92), new Spring(0.62, 0.92)];
  private readonly push = [new Spring(1.5, 0.3), new Spring(1.9, 0.26), new Spring(1.3, 0.34)];
  private readonly tilt = [new Spring(1.55, 0.24), new Spring(1.15, 0.3), new Spring(1.45, 0.24)];
  private readonly heading = new Spring(0.85, 0.8);
  private readonly sideways = [new Spring(2.7, 0.13), new Spring(5.6, 0.14), new Spring(9.4, 0.16)];
  private readonly upright = [new Spring(3.3, 0.14), new Spring(7.4, 0.16)];
  private readonly twist = new Spring(3.9, 0.15);
  private readonly squash = new Spring(4.1, 0.2);
  private readonly swell = new Float32Array(NODES);
  private readonly swellV = new Float32Array(NODES);
  private readonly dents: Dent[] = Array.from({ length: DENTS }, () => ({ spring: new Spring(6.6, 0.2), x: 0, y: 0, side: 1, held: 0, on: false }));
  private readonly fins = Array.from({ length: FIN_SLOTS }, (_, i) => {
    const feel = FIN_FEEL[i >> 1]!;
    return { root: new Spring(feel[0], feel[1]), tip: new Spring(feel[2], feel[3]), fold: new Spring(3, 0.5), was: new Vector3(), drag: 0 };
  });
  private readonly jaw = new Spring(4.6, 0.3);
  private readonly gill = new Spring(5, 0.26);
  private readonly bulge = new Spring(6.4, 0.2);
  private readonly pupil = new Spring(1.6, 0.8);
  private readonly gaze = [new Spring(5, 0.85), new Spring(5, 0.85)];
  private swimPhase = 0;
  private breath = 0;
  private yawn = -1;
  private stare = 0;
  /** How far it has turned its face to you: wanted, and now. */
  private visiting = 0;
  private visit = 0;
  private glance = { x: 0, y: 0, until: 0 };
  private nextGesture = 0.7;
  private later: { at: number; run: () => void }[] = [];
  private newborn = true;
  private readonly nodes = Array.from({ length: NODES }, () => new Vector3());
  private readonly turns = Array.from({ length: NODES }, () => new Quaternion());
  private readonly euler = new Euler();
  private readonly v = new Vector3();
  private readonly w = new Vector3();
  private readonly q = new Quaternion();

  constructor(private readonly rig: Rig) {
    this.pupil.x = 0.56;
    this.jump();
    this.update(1 / 120);
  }

  /** Be at home at once, when nobody can see it travel. */
  jump() {
    this.travel.forEach((t, i) => {
      t.x = this.home.getComponent(i);
      t.v = 0;
    });
    this.heading.x = this.yawHome();
    this.heading.v = 0;
    this.newborn = true;
  }

  private yawHome = () => (this.facing > 0 ? 0.33 : Math.PI - 0.33);

  /** Its speed while it is in the air, thrown. */
  get flight() {
    const [x, y] = this.travel;
    return this.flying && Math.hypot(x!.v, y!.v) > 4 ? this.w.set(x!.v, y!.v, 0) : null;
  }

  /** How fast it travels, in body lengths per second. */
  get speed() {
    return Math.hypot(this.travel[0]!.v, this.travel[1]!.v, this.travel[2]!.v) / LENGTH;
  }

  /**
   * A finger lands: s from the snout (0) to the end of the tail (1, the fin goes on to 1.1), h from the belly (-1) to
   * the back (1). Returns a handle for release().
   */
  press(s: number, h: number, power = 1): number {
    // The faster you go the less each single tap adds, or it would tie itself in a knot.
    const give = ((this.calm ? 0.35 : 1) * power * (0.84 + Math.random() * 0.32)) / (1 + 0.45 * this.excite);
    const at = clamp(s, 0, 1);
    const px = SNOUT + at * (TAIL - SNOUT);
    const { up, down } = profile(px);
    const y = h * (h > 0 ? up : down);
    const lever = ((s - 0.5) * LENGTH) * this.facing;
    // From above it goes down, from below it hops, in the middle mostly away from you.
    const across = clamp(h * 1.35 + 0.42 + (Math.random() - 0.5) * 0.4, -1, 1);
    const fy = -give * across;
    const fz = -give * (1 - 0.3 * Math.abs(across));

    this.push[0]!.kick(give * (Math.random() - 0.5) * 0.2);
    this.push[1]!.kick(fy * 0.4);
    this.push[2]!.kick(fz * 0.55);
    this.tilt[0]!.kick(clamp((y * fz - 0.45 * fy) * 0.42, -0.5, 0.5));
    this.tilt[1]!.kick(-lever * fz * 0.075);
    this.tilt[2]!.kick(lever * fy * 0.062);
    const local = fz * this.facing;
    MODES.forEach((m, i) => {
      this.sideways[i]!.kick(local * m.at(at) * [0.62, 0.27, 0.1][i]!);
      if (i < 2) this.upright[i]!.kick(fy * m.at(at) * [0.66, 0.24][i]!);
    });
    this.twist.kick(clamp(y * local * 0.7 + (Math.random() - 0.5) * 0.3, -0.6, 0.6) * (at < 0.5 ? 1 : -1));
    this.squash.kick(0.16 * give);
    for (let i = 0; i < NODES; i++) {
      const d = S[i]! - at;
      const wave = -1.15 * bell(d, 0.055) + 0.62 * (bell(d - 0.12, 0.06) + bell(d + 0.12, 0.06));
      this.swell[i]! += wave * 0.06 * give;
      this.swellV[i]! += wave * 4.2 * give;
    }

    const head = bell(at - 0.06, 0.13);
    this.jaw.kick(give * (0.1 + 0.34 * head + 0.1 * Math.random()));
    this.gill.kick(give * (0.03 + 0.09 * bell(at - 0.2, 0.1)));
    this.bulge.kick(give * (0.045 - 0.12 * bell(at - 0.08, 0.05)));
    this.pupil.v += 1.6 * give;
    this.fins.forEach((f, i) => {
      const near = bell(at - finRoots[i >> 1]!.s, 0.1);
      f.root.v += (Math.random() - 0.5) * 3 * give + (i & 1 ? -1 : 1) * near * 5 * give;
      f.fold.v -= 2.4 * give;
    });
    // Now and then it answers back a moment later.
    if (Math.random() < 0.38) {
      const back = (Math.random() < 0.5 ? -1 : 1) * give;
      this.after(0.07 + Math.random() * 0.09, () => {
        this.sideways[0]!.kick(back * 0.24, 0);
        this.sideways[1]!.kick(back * 0.16, 0);
        this.fins[4]!.tip.v += back * 7;
      });
    }

    this.excite = Math.min(1, this.excite + 0.085 * power);
    this.quiet = 0;
    this.sleepy = Math.min(this.sleepy, 0.3);
    this.yawn = -1;
    this.stare = Math.max(this.stare, 0.9);

    let slot = this.dents.findIndex((d) => !d.on);
    if (slot < 0) slot = this.dents.reduce((best, d, i) => (!d.held && Math.abs(d.spring.x) < Math.abs(this.dents[best]!.spring.x) ? i : best), 0);
    const dent = this.dents[slot]!;
    dent.x = FROM + at * LENGTH;
    dent.y = clamp(y, -down * 0.92, up * 0.92);
    dent.side = this.facing;
    dent.on = true;
    dent.held = 1;
    dent.spring.x = 0;
    dent.spring.v = 0;
    dent.spring.kick(0.27 * give * (0.55 + 0.45 * Math.min(1, up + down)), 0.55);
    return slot;
  }

  /** Somebody knocks from the inside, this far from the snout. */
  knock(s: number, power = 1) {
    const at = FROM + s * LENGTH;
    const dent = this.dents.find((d) => !d.on) ?? this.dents[0]!;
    Object.assign(dent, { x: at, y: 0.05, side: this.facing, on: true, held: 0 });
    dent.spring.x = 0;
    dent.spring.v = 0;
    dent.spring.kick(-0.8 * power, 0.55);
    this.sideways[0]!.kick(0.28 * power);
    this.squash.kick(-0.05 * power);
    this.bulge.kick(0.14 * power);
    this.quiet = Math.max(0, this.quiet - 1);
  }

  release(slot: number) {
    const dent = this.dents[slot];
    if (!dent?.held) return;
    // Held for a while: it springs back with what was stored.
    if (dent.held > 1) this.squash.kick(-0.05 * Math.min(1, dent.held - 1));
    dent.held = 0;
  }

  // Hold the point that was touched. Pulling across the arm from centre to finger turns
  // the fish, and gravity gradually swings the heavy end underneath the grip.
  private grip?: { slot: number; x: number; y: number; armX: number; armY: number };
  private spin = 0;
  private omega = 0;
  private bank = 0;
  private yaw = 0;
  private yawSpeed = 0;
  private flying = false;
  edge = 4;
  ceiling = 4;
  onBounce: (power: number) => void = () => {};

  grab(slot: number, x: number, y: number) {
    this.grip = { slot, x, y, armX: x - this.place.x, armY: y - this.place.y };
    this.flying = false;
    this.omega = this.yawSpeed = 0;
    // Catch it even halfway through a somersault.
    this.spin += this.extra.spin + this.extra.nose;
    this.bank += this.extra.roll;
    this.trick = null;
    this.extra.spin = this.extra.nose = this.extra.y = this.extra.roll = 0;
    for (let i = 0; i < 2; i++) {
      this.travel[i]!.x = this.place.getComponent(i);
      this.travel[i]!.v = this.push[i]!.x = this.push[i]!.v = 0;
    }
  }

  drag(x: number, y: number) {
    const g = this.grip;
    if (!g) return;
    const turn = (g.armX * (y - g.y) - g.armY * (x - g.x)) / (2 + g.armX ** 2 + g.armY ** 2);
    if (!this.calm) this.swing(turn);
    g.x = x;
    g.y = y;
  }

  private swing(angle: number) {
    const g = this.grip!;
    const c = Math.cos(angle), s = Math.sin(angle);
    const { armX, armY } = g;
    g.armX = c * armX - s * armY;
    g.armY = s * armX + c * armY;
    this.spin += angle;
  }

  letGo(vx: number, vy: number) {
    const g = this.grip;
    if (!g) return;
    this.release(g.slot);
    this.grip = undefined;
    this.flying = true;
    const speed = Math.hypot(vx, vy);
    const force = this.calm ? 0 : Math.min(1, 26 / Math.max(1, speed));
    vx *= force;
    vy *= force;
    this.travel[0]!.v = vx;
    this.travel[1]!.v = vy;
    this.omega = clamp((g.armX * vy - g.armY * vx) * 0.48, -19, 19);
    this.yawSpeed = vx * 0.62;
    this.excite = Math.min(1, this.excite + speed * force * 0.035);
    this.twist.kick(0.03 * vx);
    this.upright[0]!.kick(0.022 * vy);
  }

  private drift(dt: number) {
    const x = this.travel[0]!, y = this.travel[1]!;
    const g = this.grip;
    if (g) {
      this.quiet = 0;
      if (!this.calm) {
        this.omega += (g.armX * 5 - this.omega * 3.5) * dt;
        this.swing(this.omega * dt);
      }
      // A stiff, critically damped tether. Keep the point in reach even on the narrowest phones.
      const pull = (p: Spring, target: number) => {
        p.v += (45 * 45 * (target - p.x) - 90 * p.v) * dt;
        p.x += p.v * dt;
      };
      pull(x, clamp(g.x - g.armX, -this.edge, this.edge));
      pull(y, clamp(g.y - g.armY, this.waterBelow + 0.35, this.ceiling));
      return;
    }

    x.step(dt, this.home.x);
    y.step(dt, this.home.y);
    if (!this.flying) return;
    if (Math.abs(x.x) > this.edge) {
      x.x = Math.sign(x.x) * this.edge;
      x.v *= -0.46;
    }
    const floor = this.waterBelow + 0.45;
    if (y.x < floor || y.x > this.ceiling) {
      if (y.x < floor && y.v < -2) {
        this.onBounce(clamp(-y.v / 15, 0.35, 1.15));
        this.squash.kick(0.18);
      }
      y.x = clamp(y.x, floor, this.ceiling);
      y.v *= -0.52;
    }
    // Coast, then right the fish by the shortest turn, even after several full revolutions.
    const right = (a: number) => a - TAU * Math.round(a / TAU);
    this.spin = right(this.spin + this.omega * dt);
    this.yaw = right(this.yaw + this.yawSpeed * dt);
    this.bank = right(this.bank) * (1 - 6 * dt);
    const slow = (v: number, a: number) => v - dt * (2 * v + ease(7, 3, Math.abs(v)) * (9 * v + 38 * a));
    this.omega = slow(this.omega, this.spin);
    this.yawSpeed = slow(this.yawSpeed, this.yaw);
    if (Math.abs(this.spin) + Math.abs(this.bank) + Math.abs(this.yaw) + Math.abs(this.omega) + Math.abs(this.yawSpeed) < 0.01 && this.speed < 0.05) {
      this.flying = false;
      this.omega = this.spin = this.bank = this.yawSpeed = this.yaw = 0;
    }
  }

  perform(name: Trick, must = false) {
    if ((this.trick || this.grip) && !must) return;
    if (this.calm && !must) name = 'hop';
    this.trick = { name, t: 0, spin: Math.random() < 0.5 ? -1 : 1 };
    this.squash.kick(0.12);
  }

  private after(seconds: number, run: () => void) {
    this.later.push({ at: this.time + seconds, run });
  }

  update(dt: number) {
    const steps = Math.max(1, Math.ceil(dt * 200));
    for (let i = 0; i < steps; i++) this.step(dt / steps);
    this.write();
  }

  private step(dt: number) {
    this.time += dt;
    this.quiet += dt;
    if (this.later.length)
      this.later = this.later.filter((l) => {
        if (l.at > this.time) return true;
        l.run();
        return false;
      });
    this.excite = Math.max(0, this.excite - dt * (0.16 + this.excite * 0.3));
    this.sleepy = clamp(this.sleepy + dt * (this.tired ? 0.7 : this.quiet > 26 ? 0.12 : -1.2), 0, 1);
    this.stare = Math.max(0, this.stare - dt);
    this.visiting = this.quiet < 1 ? 0 : Math.max(0, this.visiting - dt);
    this.visit += ((this.visiting > 0 ? 1 : 0) - this.visit) * Math.min(1, dt * 3.2);
    const life = this.calm ? 0.45 : 1;
    this.moods(dt);

    // Going places.
    this.drift(dt);
    this.travel[2]!.step(dt, this.home.z);
    const vx = this.travel[0]!.v;
    const vy = this.travel[1]!.v;
    const hurry = this.calm ? 0 : Math.min(1, this.speed * 2.2);
    this.heading.step(dt, this.yawHome());
    this.push.forEach((s) => s.step(dt));
    // The nose follows the way: up when it climbs.
    this.tilt[0]!.step(dt, clamp(-vx * 0.03, -0.2, 0.2));
    this.tilt[1]!.step(dt, (0.1 * Math.sin(this.time * 0.53) + 0.05 * Math.sin(this.time * 1.27 + 1)) * life + this.facing * this.visit * 0.62);
    this.tilt[2]!.step(dt, (this.grip || this.calm ? 0 : clamp(-vy * this.facing * 0.1, -0.5, 0.5)) + 0.045 * Math.sin(this.time * 0.8 + 1) * life + this.sleepy * 0.1 * this.facing);

    // Swimming: a wave that grows towards the tail.
    const beat = 0.55 + 2.7 * Math.max(this.excite * 0.95, hurry) - 0.2 * this.sleepy;
    this.swimPhase += dt * TAU * beat;
    this.sideways.forEach((s) => s.step(dt));
    this.upright.forEach((s) => s.step(dt));
    this.twist.step(dt);
    this.squash.step(dt);

    // The ripple of flesh: a wave on a stretched skin that also pulls back to rest.
    const c = 13.5 / GAP;
    const { swell, swellV } = this;
    for (let i = 0; i < NODES; i++) {
      const left = swell[Math.max(0, i - 1)]!;
      const right = swell[Math.min(NODES - 1, i + 1)]!;
      swellV[i]! += (c * c * (left + right - 2 * swell[i]!) - 330 * swell[i]! - 7.5 * swellV[i]!) * dt;
    }
    for (let i = 0; i < NODES; i++) swell[i]! += swellV[i]! * dt;

    for (const d of this.dents) {
      if (!d.on) continue;
      if (d.held) d.held += dt * 1.6;
      d.spring.step(dt, d.held ? 0.13 : 0);
      if (!d.held && Math.abs(d.spring.x) < 0.0015 && Math.abs(d.spring.v) < 0.03) {
        d.on = false;
        d.spring.x = 0;
      }
    }

    // Breathing: mouth, then gill covers.
    this.breath += dt * (1.15 + 1.6 * this.excite - 0.45 * this.sleepy);
    const breath = Math.sin(this.breath * TAU);
    const yawn = this.yawn >= 0 ? ease(0, 0.55, this.yawn) * (1 - ease(1.25, 1.8, this.yawn)) : 0;
    if (this.yawn >= 0 && (this.yawn += dt) > 1.8) this.yawn = -1;
    this.jaw.step(dt, 0.045 + 0.035 * breath + 0.13 * this.excite + 0.42 * yawn);
    this.gill.step(dt, 0.012 + 0.017 * Math.max(0, Math.sin(this.breath * TAU - 1)) + 0.03 * this.excite + 0.06 * yawn);
    this.bulge.step(dt, -0.03 * this.sleepy);
    this.pupil.step(dt, 0.54 + 0.17 * this.excite - 0.07 * this.sleepy + 0.03 * Math.sin(this.time * 0.7));
    this.watch(dt);

    if (this.trick) this.playTrick(dt);
    this.bones(life, hurry);
    this.finsFollow(dt, life, hurry, breath);
  }

  /** What it does when nobody touches it. */
  private moods(dt: number) {
    if (this.quiet < 1.2 || this.trick) return;
    this.nextGesture -= dt;
    if (this.nextGesture > 0) return;
    const r = Math.random();
    this.nextGesture = 1.3 + Math.random() * 2.4;
    if (r < 0.24) this.glance = { x: Math.random() * 1.8 - 0.9, y: Math.random() * 1.3 - 0.6, until: this.time + 0.7 + Math.random() };
    else if (r < 0.52) {
      // A stroke or two of the tail.
      const side = Math.random() < 0.5 ? -1 : 1;
      const stroke = (k: number) => {
        this.sideways[0]!.kick(0.6 * k, 0);
        this.sideways[1]!.kick(0.32 * k, 0);
        this.upright[0]!.kick(0.2 * k, 0);
        this.tilt[1]!.kick(0.26 * k, 0);
        this.push[0]!.kick(-0.3 * this.facing, 0);
      };
      stroke(side);
      this.after(0.2, () => stroke(-side));
      if (Math.random() < 0.5) this.after(0.42, () => stroke(side * 0.8));
    } else if (r < 0.72) {
      // Turns its face to you and stares.
      this.visiting = 1.3 + Math.random() * 1.2;
      this.stare = this.visiting;
      if (Math.random() < 0.4) this.after(0.9, () => this.jaw.kick(0.2, 0));
    } else if (r < 0.84 && this.quiet > 7) this.yawn = 0;
    else {
      // A shiver from head to tail.
      [0.4, -0.55, 0.5, -0.4].forEach((k, i) =>
        this.after(i * 0.11, () => {
          this.twist.kick(k, 0);
          this.tilt[0]!.kick(k * 0.5, 0);
          this.fins.forEach((f) => (f.root.v += (Math.random() - 0.5) * 7));
          this.onShiver();
        }),
      );
    }
  }

  private watch(dt: number) {
    let x = 0;
    let y = 0;
    if (this.time < this.glance.until) ({ x, y } = this.glance);
    if (this.look && (this.stare > 0 || this.time > this.glance.until)) ({ x, y } = this.look);
    else if (this.stare > 0) x = -0.15;
    // In its own axes the snout is always to the left.
    this.gaze[0]!.step(dt, clamp(x * this.facing, -1, 1) * 0.95);
    this.gaze[1]!.step(dt, clamp(y, -1, 1) * 0.8 - 0.25 * this.sleepy);
  }

  /** Extra height, spin and depth of the running trick. */
  private readonly extra = { y: 0, x: 0, roll: 0, spin: 0, nose: 0 };
  private playTrick(dt: number) {
    const trick = this.trick!;
    const was = trick.t;
    trick.t += dt / TRICK_TIME[trick.name];
    const t = trick.t;
    const e = this.extra;
    const arc = (a: number, b: number) => (t > a && t < b ? 4 * ((t - a) / (b - a)) * (1 - (t - a) / (b - a)) : 0);
    const crouch = -0.24 * arc(0, 0.2);
    const passed = (at: number) => was < at && t >= at;
    if (trick.name === 'hop') {
      e.y = crouch + 0.85 * arc(0.14, 1);
      e.nose = 0.16 * Math.sin(clamp((t - 0.14) / 0.86, 0, 1) * TAU) * this.facing;
    } else if (trick.name === 'roll') {
      e.y = crouch + 1.05 * arc(0.14, 1);
      e.roll = trick.spin * TAU * ease(0.14, 0.94, t);
    } else if (trick.name === 'flip') {
      e.y = crouch + 1.75 * arc(0.13, 1);
      e.spin = trick.spin * TAU * ease(0.13, 0.95, t);
    } else {
      // Up, over, straight down through the surface, gone for a moment, and out again.
      const deep = this.waterBelow - 2.6;
      if (t < 0.4) {
        const u = clamp((t - 0.06) / 0.34, 0, 1);
        e.y = crouch * (1 - u) + 1.5 * Math.sin(Math.min(1, u * 1.6) * Math.PI * 0.5) * (1 - u ** 3) + deep * u ** 3;
        e.nose = this.facing * (-0.55 * ease(0.05, 0.2, t) + 1.85 * ease(0.16, 0.36, t));
      } else if (t < 0.6) {
        e.y = deep;
        e.nose = this.facing * (1.3 - 2.5 * ease(0.42, 0.56, t));
      } else {
        const u = clamp((t - 0.6) / 0.4, 0, 1);
        e.y = deep + (1.25 - deep) * Math.sin(Math.min(1, u * 1.75) * Math.PI * 0.5) - 1.25 * ease(0.5, 1, u);
        e.nose = this.facing * -1.2 * (1 - ease(0.1, 0.62, u));
      }
      if (this.calm) e.nose = 0;
      if (passed(0.3)) this.onSurface?.(true);
      if (passed(0.66)) this.onSurface?.(false);
    }
    if (passed(0.14)) {
      this.squash.kick(-0.14, 0);
      this.sideways[0]!.kick(0.3 * trick.spin, 0);
      this.fins.forEach((f) => (f.fold.v -= 6));
    }
    if (t < 1) return;
    e.y = e.x = e.roll = e.spin = e.nose = 0;
    this.squash.kick(0.11, 0);
    this.upright[0]!.kick(-0.2, 0);
    this.trick = null;
  }

  /** Lays the spine out from its bends and turns the whole body. */
  private bones(life: number, hurry: number) {
    const swim = life * (0.19 + 0.3 * Math.max(this.excite ** 1.5, hurry * 0.75) * (1 - 0.4 * this.sleepy));
    const lat = this.sideways.map((s, i) => soft(s.x, [1.3, 0.62, 0.26][i]!));
    const ver = this.upright.map((s, i) => soft(s.x, [1.05, 0.44][i]!));
    // Hovering: the back arches and sinks a little with each stroke.
    ver[0]! += 0.05 * Math.sin(this.time * 1.1 - 0.7) * life;
    const twist = soft(this.twist.x, 0.7);
    const droop = -0.12 * this.sleepy;
    let x = 0;
    let y = 0;
    let z = 0;
    let mx = 0;
    let my = 0;
    let mz = 0;
    let pa = 0;
    let pb = 0;
    for (let i = 0; i < NODES; i++) {
      const s = S[i]!;
      const phase = this.swimPhase - s * TAU * 0.92;
      const wide = 0.16 - 0.34 * s + 1.18 * s * s;
      let slopeZ = swim * ((2.36 * s - 0.34) * Math.sin(phase) - wide * TAU * 0.92 * Math.cos(phase));
      // Seen from the side a real swimming wave hardly shows, so a little of it goes up and down.
      const lag = phase - 0.7;
      const wave = 0.5 * swim * ((2.36 * s - 0.34) * Math.sin(lag) - wide * TAU * 0.92 * Math.cos(lag));
      for (let m = 0; m < 3; m++) slopeZ += lat[m]! * SLOPES[m]![i]!;
      let slopeY = droop * (1 - 2 * s) * 1.6 + wave;
      for (let m = 0; m < 2; m++) slopeY += ver[m]! * SLOPES[m]![i]!;
      const a = -Math.asin(clamp(slopeZ / LENGTH, -0.92, 0.92));
      const b = Math.asin(clamp(slopeY / LENGTH, -0.92, 0.92));
      const node = this.nodes[i]!;
      if (i) {
        const [ha, hb] = [(a + pa) / 2, (b + pb) / 2];
        x += GAP * Math.cos(hb) * Math.cos(ha);
        y += GAP * Math.sin(hb);
        z -= GAP * Math.cos(hb) * Math.sin(ha);
      }
      pa = a;
      pb = b;
      node.set(x, y, z);
      mx += x / NODES;
      my += y / NODES;
      mz += z / NODES;
      this.turns[i]!.setFromEuler(this.euler.set(twist * (1 - 2 * s), a, b, 'YZX'));
    }
    for (const n of this.nodes) n.set(n.x - mx, n.y - my, n.z - mz);

    const e = this.extra;
    const bob = this.grip ? 0 : 0.15 * Math.sin(this.time * 1.1) + 0.05 * Math.sin(this.time * 1.9 + 2);
    this.place.set(
      this.travel[0]!.x + soft(this.push[0]!.x, 0.6) + e.x,
      this.travel[1]!.x + soft(this.push[1]!.x, 0.95) + bob * life - 0.14 * this.sleepy + e.y,
      this.travel[2]!.x + soft(this.push[2]!.x, 1),
    );
    // Turn towards the way it looks, then lean, then spin as you see it.
    this.turn.setFromEuler(this.euler.set(soft(this.tilt[0]!.x, 0.7), 0, soft(this.tilt[2]!.x, 0.6) + e.spin + e.nose + this.spin, 'ZXY'));
    this.q.setFromEuler(this.euler.set(e.roll + this.bank, this.heading.x + this.yaw + soft(this.tilt[1]!.x, 0.6), 0, 'YXZ'));
    this.turn.multiply(this.q);
    const q = soft(this.squash.x, 0.3);
    this.scale.set(1 + q * 0.42, 1 - q, 1 + q * 0.5);
  }

  /** Fins trail behind their roots. */
  private finsFollow(dt: number, life: number, hurry: number, breath: number) {
    const lively = Math.max(this.excite, hurry);
    this.fins.forEach((f, i) => {
      const n = i >> 1;
      if (i & 1 && !FINS[n]!.paired) return;
      const { s, out, bend } = finRoots[n]!;
      const far = i & 1 ? -1 : 1;
      const at = s * (NODES - 1);
      const k = Math.min(NODES - 2, Math.floor(at));
      this.v.copy(out).setZ(out.z * far).applyQuaternion(this.turns[k]!);
      this.w.copy(this.nodes[k]!).lerp(this.nodes[k + 1]!, at - k).add(this.v).applyQuaternion(this.turn).add(this.place);
      if (this.newborn) f.was.copy(this.w);
      this.v.copy(bend).setZ(bend.z * far).applyQuaternion(this.turns[k]!).applyQuaternion(this.turn);
      const speed = this.w.clone().sub(f.was).dot(this.v) / dt;
      f.was.copy(this.w);
      f.drag += (speed - f.drag) * Math.min(1, dt * 60);
      const pull = clamp(-f.drag * FIN_FEEL[n]![4], -1.15, 1.15);
      let rest = 0;
      let curl = 0;
      let fold = 0;
      if (n === 5) {
        // The front fins scull.
        const row = this.time * (2.1 + 5 * lively) + (i & 1 ? 1.3 : 0);
        rest = 0.14 + 0.32 * Math.sin(row) * life + 0.25 * lively;
        curl = 0.38 * Math.sin(row - 1.1) * life;
        fold = 0.35 * hurry - 0.25 * this.excite;
      } else if (n === 4) {
        rest = 0.06 + 0.1 * Math.sin(this.time * 1.7 + (i & 1 ? 0.8 : 0)) * life + 0.18 * lively;
        curl = 0.12 * Math.sin(this.time * 1.7 - 0.8) * life;
      } else if (n === 0) {
        curl = 0.07 * Math.sin(this.time * 1.4) * life;
        fold = 0.32 + 0.3 * this.sleepy - 0.75 * this.excite + 0.03 * breath;
      } else if (n === 2) fold = 0.02 * breath;
      f.root.step(dt, rest + pull * 0.55);
      f.tip.step(dt, curl + pull * 0.9);
      f.fold.step(dt, fold);
    });
    this.newborn = false;
  }

  /** Puts something on top of the head, this far above the middle of it. Within the trout's own axes. */
  seat(hat: Object3D, up: number) {
    const k = 5;
    hat.quaternion.copy(this.turns[k]!);
    hat.position.set(0, up, 0).applyQuaternion(hat.quaternion).add(this.nodes[k]!);
    hat.rotateZ(0.24);
  }

  private write() {
    const { uSpine, uTurn, uDent, uFin, uFace, uGaze } = this.rig;
    for (let i = 0; i < NODES; i++) {
      const n = this.nodes[i]!;
      uSpine.value[i]!.set(n.x, n.y, n.z, 1 + soft(this.swell[i]!, 0.3));
      const t = this.turns[i]!;
      uTurn.value[i]!.set(t.x, t.y, t.z, t.w);
    }
    this.dents.forEach((d, i) => uDent.value[i]!.set(d.x, d.y, d.on ? soft(d.spring.x, 0.34) : 0, d.side));
    this.fins.forEach((f, i) => uFin.value[i]!.set(soft(f.root.x, 1), soft(f.tip.x, 1.3), soft(f.fold.x, 0.7), 0.05 + 0.1 * this.excite));
    uFace.value.set(clamp(this.jaw.x, 0, 0.62), clamp(this.gill.x, 0, 0.17), clamp(this.bulge.x, -0.07, 0.09), this.time);
    uGaze.value.set(this.gaze[0]!.x, this.gaze[1]!.x, clamp(this.pupil.x, 0.4, 0.8), 0);
  }

  /** The spine in the world, for finding what a finger touches: places from the snout to the end of the tail fin. */
  outline(out: { axis: Vector3; back: Vector3; belly: Vector3 }[]) {
    for (let i = 0; i < out.length; i++) {
      const s = (i / (out.length - 1)) * 1.115;
      const on = Math.min(s, 1);
      const at = on * (NODES - 1);
      const k = Math.min(NODES - 2, Math.floor(at));
      const { up, down } = profile(SNOUT + on * (TAIL - SNOUT));
      const fan = s > 1 ? (s - 1) / 0.115 : 0;
      const sail = 0.55 * bell(s - 0.56, 0.075);
      const o = out[i]!;
      const past = (s - on) * LENGTH;
      const spot = (v: Vector3, y: number) => v.set(past, y, 0).applyQuaternion(this.turns[k]!).add(this.w.copy(this.nodes[k]!).lerp(this.nodes[k + 1]!, at - k)).multiply(this.scale).applyQuaternion(this.turn).add(this.place);
      spot(o.axis, 0);
      spot(o.back, up + sail + fan * 0.42);
      spot(o.belly, -down - fan * 0.3);
    }
    return out;
  }
}
