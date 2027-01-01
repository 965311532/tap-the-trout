// Words are things here: solid poster letters that fly out of a mouth, hang in the air and then fall on the ground,
// where they stay behind. The count is made of the same ones.
import { BatchedMesh, BufferAttribute, Color, ExtrudeGeometry, Matrix4, MeshLambertMaterial, Quaternion, ShapePath, Vector3 } from 'three';
import GLYPHS from './glyphs.json';
import { FLOOR } from './matter';

const MANY = 460;
const DEEP = 260;
const glyphs = GLYPHS as unknown as Record<string, [number, string]>;
/** Height of a capital, for letters of size 1. */
export const CAP = 0.73;
/** As this alphabet has it: capitals, with Italian accents. */
export const capitals = (text: string) =>
  [...text.toLocaleUpperCase('it').replace(/['‘]/g, '’').replace(/[“”"]/g, '’').replace(/…/g, '...').replace(/—|–/g, '-')].map((c) => (c === ' ' || glyphs[c] ? c : (c.normalize('NFD')[0]! in glyphs ? c.normalize('NFD')[0]! : ''))).join('');
const width = (c: string) => (c === ' ' ? 250 : (glyphs[c]?.[0] ?? 0) + 12) / 1000;
export const measure = (text: string) => [...text].reduce((sum, c) => sum + width(c), 0);
/** Breaks a sentence into lines about as long as each other. */
export function wrap(text: string, room: number): string[] {
  const words = text.split(' ');
  const least = Math.max(1, Math.ceil(measure(text) / room));
  for (let wanted = measure(text) / least; ; wanted = Math.min(room, wanted + 0.25)) {
    const lines = [''];
    for (const word of words) {
      const longer = lines.at(-1) ? `${lines.at(-1)} ${word}` : word;
      if (!lines.at(-1) || measure(longer) <= wanted) lines[lines.length - 1] = longer;
      else lines.push(word);
    }
    if (lines.length <= least || wanted >= room) return lines;
  }
}

type State = 'fly' | 'fall' | 'rest';
interface Letter {
  id: number;
  c: string;
  p: Vector3;
  v: Vector3;
  q: Quaternion;
  /** Axis and speed of the tumbling. */
  spin: Vector3;
  to: Vector3;
  size: number;
  grown: number;
  wait: number;
  state: State;
  age: number;
}
const FLAT = new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), -Math.PI / 2);
const between = (a: number, b: number) => a + Math.random() * (b - a);

export class Letters {
  readonly mesh: BatchedMesh;
  private readonly cut = new Map<string, number>();
  private readonly all: Letter[] = [];
  private speech: Letter[] = [];
  private digits: (Letter | null)[] = [];
  private shown = '';
  calm = false;
  /** One of them lands. */
  onLand: (size: number, speed: number) => void = () => {};
  private readonly m = new Matrix4();
  private readonly s = new Vector3();
  private readonly turn = new Quaternion();
  private readonly axis = new Vector3();
  private readonly colour = new Color();

  constructor() {
    const paint = new MeshLambertMaterial({ vertexColors: true });
    // Poster paint: a word can be read in the shade too.
    paint.onBeforeCompile = (shader) => {
      shader.fragmentShader = shader.fragmentShader.replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += diffuseColor.rgb * 0.5;');
    };
    this.mesh = new BatchedMesh(MANY, 150_000, 0, paint);
    this.mesh.frustumCulled = this.mesh.perObjectFrustumCulled = this.mesh.sortObjects = false;
    this.mesh.castShadow = this.mesh.receiveShadow = true;
  }

  private shape(c: string) {
    let id = this.cut.get(c);
    if (id === undefined) {
      const path = new ShapePath();
      for (const [, kind, numbers] of glyphs[c]![1].matchAll(/([A-Z])([-\d,]*)/g)) {
        const n = numbers ? numbers.split(',').map(Number) : [];
        if (kind === 'M') path.moveTo(n[0]!, n[1]!);
        else if (kind === 'L') path.lineTo(n[0]!, n[1]!);
        else if (kind === 'Q') path.quadraticCurveTo(n[0]!, n[1]!, n[2]!, n[3]!);
        else if (kind === 'C') path.bezierCurveTo(n[0]!, n[1]!, n[2]!, n[3]!, n[4]!, n[5]!);
      }
      const g = new ExtrudeGeometry(path.toShapes(), { depth: DEEP, bevelEnabled: false, curveSegments: 4 });
      g.translate(-glyphs[c]![0] / 2, -365, -DEEP / 2).scale(0.001, 0.001, 0.001);
      g.deleteAttribute('uv');
      // Paint on the faces, shade on the sides.
      const normal = g.getAttribute('normal');
      const tint = new Float32Array(normal.count * 3);
      for (let i = 0; i < normal.count; i++) tint.fill(Math.abs(normal.getZ(i)) > 0.5 ? 1 : 0.16, i * 3, i * 3 + 3);
      g.setAttribute('color', new BufferAttribute(tint, 3));
      id = this.mesh.addGeometry(g);
      this.cut.set(c, id);
    }
    return id;
  }

  private make(c: string, colour: string, size: number, from: Vector3, to: Vector3, wait = 0): Letter {
    if (this.all.length >= MANY - 4) {
      const old = this.all.findIndex(({ state }) => state !== 'fly');
      if (old >= 0) this.take(this.all[old]!);
      else this.take(this.all[0]!);
    }
    const id = this.mesh.addInstance(this.shape(c));
    this.mesh.setColorAt(id, this.colour.set(colour));
    const letter: Letter = { id, c, p: from.clone(), v: new Vector3(between(-3, 3), between(1, 5), between(0, 3)), q: new Quaternion(), spin: new Vector3(), to: to.clone(), size, grown: 0, wait, state: 'fly', age: 0 };
    this.all.push(letter);
    return letter;
  }
  private take(letter: Letter) {
    this.mesh.deleteInstance(letter.id);
    this.all.splice(this.all.indexOf(letter), 1);
  }

  /** Says something: the letters fly `from` a mouth and hang around `at`. Returns how long it takes to read. */
  say(text: string, from: Vector3, at: Vector3, room: number, most: number, colour: string, rows: number) {
    this.hush();
    const letters = capitals(text);
    // Short words shout; long ones get smaller.
    let fit = most;
    let lines: string[];
    do lines = wrap(letters, room / (fit *= 0.95));
    while (fit > 0.3 && (lines.length > rows || Math.max(...lines.map(measure)) * fit > room));
    let i = 0;
    lines.forEach((line, row) => {
      let x = (-measure(line) / 2) * fit;
      const y = ((lines.length - 1) / 2 - row) * fit * 0.94;
      for (const c of line) {
        const wide = width(c) * fit;
        if (c !== ' ') this.speech.push(this.make(c, colour, fit, from, this.s.set(at.x + x + wide / 2, at.y + y, at.z), i * 0.014));
        x += wide;
        i++;
      }
    });
    return 1.1 + letters.length * 0.045;
  }
  /** What was being said falls down. `blast`: away from here. */
  hush(blast?: Vector3) {
    for (const letter of this.speech) this.drop(letter, blast);
    this.speech = [];
  }
  get talking() {
    return this.speech.length > 0;
  }

  /** A noise: one small word that flies and falls. */
  shout(text: string, from: Vector3, colour: string, size: number) {
    const letters = capitals(text);
    let x = (-measure(letters) / 2) * size;
    const lean = between(-3, 3);
    for (const c of letters) {
      const wide = width(c) * size;
      this.s.set(from.x + x + wide / 2, from.y + 0.4, from.z + 0.6);
      const letter = this.make(c, colour, size, this.s, this.s);
      letter.grown = 0.5;
      letter.state = 'fall';
      letter.v.set(lean + x * 1.6, between(6.5, 8), between(0.5, 1.6));
      letter.spin.set(between(-3, 3), between(-2, 2), between(-5, 5));
      x += wide;
    }
  }

  /** The count, hanging at `at`. Digits that change drop off. */
  number(text: string, at: Vector3, room: number, most: number, colour: string) {
    const size = Math.min(most, room / measure(text));
    let x = (-measure(text) / 2) * size;
    const fresh = this.shown.length !== text.length;
    [...text].forEach((c, i) => {
      const wide = width(c) * size;
      this.s.set(at.x + x + wide / 2, at.y, at.z);
      const old = this.digits[i];
      if (old && old.c === c) old.to.copy(this.s), (old.size = size);
      else {
        if (old) {
          this.drop(old, undefined, 1.1);
          old.p.z -= 0.7;
        }
        const letter = this.make(c, colour, size, this.s, this.s);
        letter.grown = fresh ? 0 : 0.55;
        letter.v.set(0, 0, 9);
        this.digits[i] = letter;
      }
      x += wide;
    });
    for (const extra of this.digits.splice(text.length)) if (extra) this.drop(extra, undefined, 1.1);
    this.shown = text;
  }
  /** Gives every digit a push. */
  nudge() {
    for (const d of this.digits) d?.v.add(this.s.set(0, between(1, 3), between(-2, 4)));
  }
  paint(colour: string) {
    for (const d of this.digits) if (d) this.mesh.setColorAt(d.id, this.colour.set(colour));
  }

  /** `small`: shrinks to this on the way down. */
  private drop(letter: Letter, blast?: Vector3, small = letter.size) {
    if (this.calm || letter.wait > 0) return this.take(letter);
    letter.state = 'fall';
    letter.age = 0;
    letter.grown = letter.size / small;
    letter.size = small;
    letter.v.set(between(-1.2, 1.2), between(0, 3), between(0.5, 3));
    letter.spin.set(between(-4, 4), between(-3, 3), between(-4, 4));
    // A digit gets out of the way of the one that takes its place.
    if (this.digits.includes(letter)) letter.v.set(between(-2.5, 2.5), -7, between(-4, -2));
    if (blast) letter.v.add(this.s.copy(letter.p).sub(blast).setZ(between(1, 5)).normalize().multiplyScalar(between(6, 13)));
  }

  /** Something flies through: letters in its way go with it. */
  knock(at: Vector3, speed: Vector3) {
    for (const l of this.all) {
      if (this.digits.includes(l) || l.p.distanceToSquared(at) > 3.4) continue;
      if (l.state === 'fly') this.speech = this.speech.filter((other) => other !== l);
      l.state = 'fall';
      l.age = 0;
      l.v.copy(speed).multiplyScalar(0.7).add(this.s.set(between(-2, 2), between(2, 6), between(-1, 3)));
      l.spin.set(between(-9, 9), between(-9, 9), between(-9, 9));
    }
  }

  /** `travel`: how far the ground has come towards you. */
  update(dt: number, travel: number, near: number) {
    for (const l of [...this.all]) {
      if ((l.wait -= dt) > 0) {
        this.mesh.setVisibleAt(l.id, false);
        continue;
      }
      this.mesh.setVisibleAt(l.id, true);
      l.age += dt;
      l.grown += (1 - l.grown) * Math.min(1, dt * 11);
      if (l.state === 'fly') {
        if (this.calm) l.p.copy(l.to), (l.grown = 1);
        // A spring, in steps short enough to stay calm on a slow phone.
        else
          for (let i = 0, n = Math.ceil(dt * 90); i < n; i++) {
            const h = dt / n;
            l.v.addScaledVector(this.s.copy(l.to).sub(l.p), 190 * h).multiplyScalar(1 - 15 * h);
            l.p.addScaledVector(l.v, h);
          }
        const sway = this.calm ? 0 : 0.05 * Math.sin(l.age * 2 + l.to.x);
        l.q.setFromAxisAngle(this.axis.set(0.25, 1, 0).normalize(), sway + l.v.x * 0.03);
      } else {
        const low = FLOOR + (l.state === 'rest' ? 0.14 * l.size : 0.3 * l.size);
        if (l.state === 'fall') {
          l.v.y -= 21 * dt;
          l.p.addScaledVector(l.v, dt);
          const fast = l.spin.length();
          if (fast > 0.01) l.q.premultiply(this.turn.setFromAxisAngle(this.axis.copy(l.spin).divideScalar(fast), fast * dt));
          if (l.p.y < low) {
            l.p.y = low;
            if (l.v.y < -2.4) this.onLand(l.size, -l.v.y);
            l.v.set(l.v.x * 0.55, l.v.y < -2.4 ? l.v.y * -0.34 : 0, l.v.z * 0.55);
            l.spin.multiplyScalar(0.5);
            if (!l.v.y) l.state = 'rest';
          }
        } else {
          // Settles on its back, whichever way it came down.
          this.axis.set(1, 0, 0).applyQuaternion(l.q);
          this.turn.setFromAxisAngle(this.s.set(0, 1, 0), Math.atan2(-this.axis.z, this.axis.x)).multiply(FLAT);
          l.q.slerp(this.turn, Math.min(1, dt * 12));
          l.p.y += (low - l.p.y) * Math.min(1, dt * 12);
        }
        l.p.z += travel;
        if (l.p.z > near || l.age > 14) {
          l.p.y -= dt;
          if (l.p.z > near || l.age > 15) {
            this.take(l);
            continue;
          }
        }
      }
      this.mesh.setMatrixAt(l.id, this.m.compose(l.p, l.q, this.s.setScalar(l.size * l.grown)));
    }
  }
}
