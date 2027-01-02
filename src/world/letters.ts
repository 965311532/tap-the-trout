// What is said hangs in the air in solid letters, under the name of whoever says it, for as long as it takes to read. Then
// the letters drop into the water and are gone. The count is made of the same ones.
import { BatchedMesh, BufferAttribute, Color, ExtrudeGeometry, Matrix4, Mesh, MeshBasicMaterial, PlaneGeometry, Quaternion, ShaderMaterial, ShapePath, Vector3 } from 'three';
import GLYPHS from './glyphs.json';
import { FLOOR } from './matter';

const MANY = 200;
const DEEP = 130;
const glyphs = GLYPHS as unknown as Record<string, [number, string]>;
/** With what this alphabet has. */
export const spell = (text: string) => [...text.replace(/['‘]/g, '’').replace(/…/g, '...').replace(/—|–/g, '-')].map((c) => (c === ' ' || glyphs[c] ? c : (c.normalize('NFD')[0]! in glyphs ? c.normalize('NFD')[0]! : ''))).join('');
const width = (c: string) => (c === ' ' ? 230 : (glyphs[c]?.[0] ?? 0) + 12) / 1000;
export const measure = (text: string) => [...text].reduce((sum, c) => sum + width(c), 0);
/** Breaks a sentence into lines about as long as each other. */
export function wrap(text: string, room: number): string[] {
  const words = text.split(' ');
  const least = Math.max(1, Math.ceil(measure(text) / room));
  for (let wanted = measure(text) / least; ; wanted = Math.min(room, wanted + 0.2)) {
    const lines = [''];
    for (const word of words) {
      const longer = lines.at(-1) ? `${lines.at(-1)} ${word}` : word;
      if (!lines.at(-1) || measure(longer) <= wanted) lines[lines.length - 1] = longer;
      else lines.push(word);
    }
    if (lines.length <= least || wanted >= room) return lines;
  }
}

interface Letter {
  id: number;
  c: string;
  p: Vector3;
  v: Vector3;
  q: Quaternion;
  spin: Vector3;
  to: Vector3;
  size: number;
  grown: number;
  wait: number;
  /** Seconds since it began to fall; -1: it hangs. */
  fall: number;
  age: number;
}
const between = (a: number, b: number) => a + Math.random() * (b - a);

export class Letters {
  readonly mesh: BatchedMesh;
  /** A little dark air behind the words, so that they can be read in front of anything. */
  readonly smoke: Mesh<PlaneGeometry, ShaderMaterial>;
  private thick = 0;
  private readonly cut = new Map<string, number>();
  private readonly all: Letter[] = [];
  private speech: Letter[] = [];
  private digits: Letter[] = [];
  calm = false;
  /** One of them falls into the water. */
  onLand: (x: number, z: number, size: number) => void = () => {};
  private readonly m = new Matrix4();
  private readonly s = new Vector3();
  private readonly turn = new Quaternion();
  private readonly axis = new Vector3();
  private readonly colour = new Color();

  constructor() {
    this.mesh = new BatchedMesh(MANY, 90_000, 0, new MeshBasicMaterial({ vertexColors: true, toneMapped: false }));
    this.mesh.frustumCulled = this.mesh.perObjectFrustumCulled = this.mesh.sortObjects = false;
    this.smoke = new Mesh(
      new PlaneGeometry(2, 2),
      new ShaderMaterial({
        transparent: true,
        depthWrite: false,
        uniforms: { uThick: { value: 0 }, uTint: { value: new Color() } },
        vertexShader: 'varying vec2 q; void main() { q = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
        fragmentShader: `varying vec2 q; uniform float uThick; uniform vec3 uTint;
          void main() {
            float r = dot(q * q, q * q);
            gl_FragColor = vec4(uTint, uThick * smoothstep(1.0, 0.0, r));
            #include <colorspace_fragment>
          }`,
      }),
    );
    this.smoke.renderOrder = 7;
    this.mesh.renderOrder = 8;
    this.smoke.visible = false;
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
      const g = new ExtrudeGeometry(path.toShapes(), { depth: DEEP, bevelEnabled: false, curveSegments: 3 });
      g.translate(-glyphs[c]![0] / 2, -300, -DEEP / 2).scale(0.001, 0.001, 0.001);
      g.deleteAttribute('uv');
      // Bright faces, dark sides.
      const normal = g.getAttribute('normal');
      const tint = new Float32Array(normal.count * 3);
      for (let i = 0; i < normal.count; i++) tint.fill(Math.abs(normal.getZ(i)) > 0.5 ? 1 : normal.getY(i) > 0.4 ? 0.3 : 0.1, i * 3, i * 3 + 3);
      g.setAttribute('color', new BufferAttribute(tint, 3));
      id = this.mesh.addGeometry(g);
      this.cut.set(c, id);
    }
    return id;
  }

  private make(c: string, colour: string, size: number, to: Vector3, wait = 0): Letter {
    if (this.all.length >= MANY - 4) this.take(this.all.find((l) => l.fall >= 0) ?? this.all[0]!);
    const id = this.mesh.addInstance(this.shape(c));
    this.mesh.setColorAt(id, this.colour.set(colour));
    const letter: Letter = { id, c, p: to.clone(), v: new Vector3(), q: new Quaternion(), spin: new Vector3(), to: to.clone(), size, grown: 0, wait, fall: -1, age: 0 };
    this.all.push(letter);
    return letter;
  }
  private take(letter: Letter) {
    this.mesh.deleteInstance(letter.id);
    this.all.splice(this.all.indexOf(letter), 1);
  }
  private line(text: string, x: number, y: number, z: number, size: number, colour: string, from: number, each: number) {
    for (const c of text) {
      const wide = width(c) * size;
      if (c !== ' ') this.speech.push(this.make(c, colour, size, this.s.set(x + wide / 2, y, z), from + 0.16));
      x += wide;
      from += each;
    }
    return from;
  }

  /** Somebody says something, around `at`, in at most `rows` rows; their name is over it. */
  say(name: string, text: string, at: Vector3, room: number, most: number, colour: string, rows: number) {
    this.hush();
    const letters = spell(text);
    let fit = most;
    let lines: string[];
    do lines = wrap(letters, room / (fit *= 0.96));
    while (fit > 0.3 && (lines.length > rows || Math.max(...lines.map(measure)) * fit > room));
    const tall = fit * 0.98;
    const small = Math.min(0.5, fit * 0.62);
    let y = at.y + ((lines.length - 1) / 2) * tall;
    const who = spell(name);
    this.line(who, at.x - (measure(who) * small) / 2, y + tall * 0.66 + small * 0.34, at.z, small, `#${this.colour.set(colour).multiplyScalar(0.62).getHexString()}`, 0, 0);
    let wait = 0;
    for (const line of lines) {
      wait = this.line(line, at.x - (measure(line) * fit) / 2, y, at.z, fit, colour, wait, 0.012);
      y -= tall;
    }
    const wide = Math.max(...lines.map(measure)) * fit;
    this.smoke.position.set(at.x, at.y + small * 0.4, at.z - 0.5);
    this.smoke.scale.set(wide * 0.62 + 0.9, (lines.length * tall + small) * 0.72 + 0.35, 1);
    this.thick = 1;
  }
  /** What was being said falls into the water. */
  hush() {
    for (const l of this.speech) {
      if (this.calm || l.wait > 0) {
        this.take(l);
        continue;
      }
      l.fall = 0;
      l.wait = Math.random() * 0.05;
      l.v.set(between(-0.5, 0.5), between(-4, -2.5), between(-0.3, 0.6));
      l.spin.set(between(-2.5, 2.5), between(-1.5, 1.5), between(-2.5, 2.5));
    }
    this.speech = [];
    this.thick = 0;
  }
  get talking() {
    return this.speech.length > 0;
  }

  /** The count, in the middle of `at`. */
  number(text: string, at: Vector3, room: number, most: number, colour: string) {
    const size = Math.min(most, room / measure(text));
    let x = at.x - (measure(text) / 2) * size;
    const fresh = this.digits.length !== text.length;
    for (const d of this.digits.splice(text.length)) this.take(d);
    [...text].forEach((c, i) => {
      const wide = width(c) * size;
      this.s.set(x + wide / 2, at.y, at.z);
      const old = this.digits[i];
      if (old?.c === c) old.to.copy(this.s), (old.size = size), fresh && old.p.copy(this.s);
      else {
        if (old) this.take(old);
        const d = (this.digits[i] = this.make(c, colour, size, this.s));
        d.grown = fresh ? 1 : 0.72;
      }
      x += wide;
    });
  }
  paint(colour: string, smoke: string) {
    for (const d of this.digits) this.mesh.setColorAt(d.id, this.colour.set(colour));
    this.smoke.material.uniforms.uTint!.value.set(smoke);
  }

  /** Something flies through: letters in its way are knocked about, and come back. */
  knock(at: Vector3, speed: Vector3) {
    for (const l of this.speech) {
      if (l.p.distanceToSquared(at) > 3 || l.v.lengthSq() > 30) continue;
      l.v.copy(speed).multiplyScalar(0.8).add(this.s.set(between(-3, 3), between(-2, 4), between(-1, 3)));
      l.spin.set(0, 0, between(-7, 7));
      l.q.setFromAxisAngle(this.axis.set(0, 0, 1), between(-1, 1));
    }
  }

  update(dt: number) {
    const { uThick } = this.smoke.material.uniforms as { uThick: { value: number } };
    uThick.value += (this.thick * 0.62 - uThick.value) * Math.min(1, dt * (this.thick ? 9 : 4));
    this.smoke.visible = uThick.value > 0.01;
    for (const l of [...this.all]) {
      const on = (l.wait -= dt) <= 0;
      this.mesh.setVisibleAt(l.id, on || l.fall >= 0);
      if (!on && l.fall < 0) continue;
      l.age += dt;
      l.grown += (1 - l.grown) * Math.min(1, dt * 16);
      if (l.fall < 0) {
        if (this.calm) l.p.copy(l.to), (l.grown = 1);
        else
          for (let i = 0, n = Math.ceil(dt * 90); i < n; i++) {
            const h = dt / n;
            l.v.addScaledVector(this.s.copy(l.to).sub(l.p), 130 * h).multiplyScalar(1 - 13 * h);
            l.p.addScaledVector(l.v, h);
          }
        l.q.slerp(this.turn.identity(), Math.min(1, dt * 7));
      } else if (on) {
        l.fall += dt;
        l.v.y -= 15 * dt;
        l.p.addScaledVector(l.v, dt);
        const fast = l.spin.length();
        if (fast > 0.01) l.q.premultiply(this.turn.setFromAxisAngle(this.axis.copy(l.spin).divideScalar(fast), fast * dt));
        if (l.p.y < FLOOR - l.size * 0.3 || l.fall > 3) {
          this.onLand(l.p.x, l.p.z, l.size);
          this.take(l);
          continue;
        }
      }
      this.mesh.setMatrixAt(l.id, this.m.compose(l.p, l.q, this.s.setScalar(l.size * l.grown)));
    }
  }
}
