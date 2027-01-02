// The sky of each place, and the round thing that hangs in it with the count on its face: a moon, a bell, a window, a shield,
// the mouth of a well, the sun.
import { BackSide, Color, Group, LatheGeometry, Mesh, PlaneGeometry, ShaderMaterial, SphereGeometry, Vector2 } from 'three';
import { Kit } from './kit';
import { air, NOISE, piece } from './matter';

export type Disc = 'moon' | 'bell' | 'rose' | 'shield' | 'well' | 'sun';
const KINDS: Disc[] = ['moon', 'bell', 'rose', 'shield', 'well', 'sun'];

export class Sky {
  readonly dome: Mesh;
  /** What carries the count. */
  readonly disc = new Group();
  private readonly face: Mesh;
  private readonly bell: Mesh;
  private readonly shield: Mesh;
  private swing = 0;
  private kind: Disc = 'moon';
  private readonly u = {
    ...air,
    uHigh: { value: new Color() },
    uShine: { value: new Color() },
    /** How many stars, how much cloud. */
    uNight: { value: new Vector2(1, 1) },
    uKind: { value: 0 },
    uBeat: { value: 0 },
  };

  constructor() {
    this.dome = new Mesh(
      new SphereGeometry(95, 24, 16),
      new ShaderMaterial({
        side: BackSide,
        depthWrite: false,
        uniforms: this.u,
        vertexShader: 'varying vec3 d; void main() { d = position; gl_Position = projectionMatrix * viewMatrix * vec4(position + cameraPosition, 1.0); }',
        fragmentShader: `varying vec3 d; uniform vec3 uHigh, uFog, uShine; uniform vec2 uNight; uniform float uTime;
          ${NOISE}
          void main() {
            vec3 n = normalize(d);
            vec2 p = n.xy / max(0.15, -n.z);
            vec3 c = mix(uFog, uHigh, smoothstep(-0.02, 0.62, n.y));
            // Long thin clouds, lit by whatever shines.
            float veil = noise(vec2(p.x * 1.6 + uTime * 0.01, p.y * 6.0)) * 0.6 + noise(vec2(p.x * 4.1 - uTime * 0.016, p.y * 15.0)) * 0.4;
            float cloud = smoothstep(0.45, 0.85, veil) * uNight.y;
            c = mix(c, uFog * 0.75 + uShine * 0.1, cloud * 0.6);
            for (int k = 0; k < 2; k++) {
              vec2 s = p * (k == 0 ? 17.0 : 31.0), i = floor(s);
              float h = hash(i + float(k) * 19.0);
              vec2 at = fract(s) - 0.25 - 0.5 * vec2(fract(h * 61.0), fract(h * 317.0));
              c += vec3(0.8, 0.85, 1.0) * step(0.86, h) * smoothstep(0.09, 0.015, length(at)) * (0.55 + 0.45 * sin(uTime * 1.3 + h * 300.0)) * uNight.x * smoothstep(0.0, 0.3, n.y) * (1.0 - cloud);
            }
            gl_FragColor = vec4(c, 1.0);
            #include <tonemapping_fragment>
            #include <colorspace_fragment>
          }`,
      }),
    );
    // After what stands in front of it.
    this.dome.renderOrder = 2;
    this.dome.frustumCulled = false;

    // Three times as wide as the disc itself, for its glow.
    this.face = new Mesh(
      new PlaneGeometry(6, 6),
      new ShaderMaterial({
        transparent: true,
        depthWrite: false,
        uniforms: this.u,
        vertexShader: 'varying vec2 q; void main() { q = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
        fragmentShader: `varying vec2 q; uniform vec3 uShine; uniform float uTime, uKind, uBeat;
          ${NOISE}
          void main() {
            float r = length(q), a = atan(q.y, q.x);
            float edge = fwidth(r) * 1.2;
            float in_ = 1.0 - smoothstep(1.0 - edge, 1.0 + edge, r);
            float out_ = smoothstep(3.0, 1.2, r);
            vec3 c = uShine; float alpha = 0.0;
            if (uKind < 0.5) { // the moon, in a ring of frost
              float seas = noise(q * 1.7 + 4.0) * 0.55 + noise(q * 4.3) * 0.3 + noise(q * 11.0) * 0.15;
              c = uShine * mix(0.62, 1.06, smoothstep(0.3, 0.62, seas)) * (0.86 + 0.2 * pow(r, 5.0));
              float ring = exp(-34.0 * abs(r - 1.34)) * 0.5 + exp(-7.0 * abs(r - 1.34)) * 0.14;
              float halo = (ring + 0.42 * exp(-2.1 * max(0.0, r - 1.0))) * (1.0 + 0.5 * uBeat);
              alpha = mix(halo * out_, 1.0, in_);
              c = mix(uShine, c, in_);
            } else if (uKind < 1.5) { // behind the bell, only air
              alpha = 0.3 * exp(-1.1 * r) * out_;
            } else if (uKind < 2.5) { // a rose window with somebody at home
              float petals = abs(fract(a / 6.2832 * 12.0) - 0.5);
              float lead = smoothstep(0.03, 0.05, abs(r - 0.66)) * smoothstep(0.03, 0.05, abs(r - 0.93));
              lead *= r > 0.66 ? smoothstep(0.03, 0.06, petals * r) : 1.0;
              lead *= r > 0.66 && r < 0.93 ? smoothstep(0.0, 0.02, 0.13 - length(vec2((petals - 0.5) * r * 0.5236, r - 0.8))) + 0.16 : 1.0;
              float pane = hash(vec2(floor(a / 6.2832 * 12.0), step(0.66, r)));
              vec3 glass = mix(uShine, uShine * vec3(1.0, 0.45, 0.3), step(0.66, r) * step(0.5, pane)) * (0.8 + 0.3 * noise(q * 6.0));
              c = mix(uShine, mix(vec3(0.012, 0.01, 0.022), glass * (0.95 + 0.25 * uBeat), lead), in_);
              alpha = mix(0.42 * exp(-2.6 * max(0.0, r - 1.0)) * out_, 1.0, in_);
            } else if (uKind < 3.5) {
              alpha = 0.16 * exp(-1.2 * r) * out_;
            } else if (uKind < 4.5) { // far above, the night through moving water
              float waves = sin(r * 17.0 - uTime * 1.7 + 3.0 * noise(q * 2.0 + uTime * 0.25)) * 0.5 + 0.5;
              float wob = r + 0.04 * sin(a * 5.0 + uTime) + 0.03 * sin(a * 9.0 - uTime * 1.3);
              float mouth = 1.0 - smoothstep(0.93, 1.03, wob);
              c = uShine * (0.72 + 0.3 * waves * smoothstep(0.1, 0.9, r));
              alpha = mix((0.5 * exp(-2.4 * max(0.0, r - 1.0)) + 0.1 * smoothstep(0.1, 0.7, noise(vec2(a * 5.0, uTime * 0.2)))) * out_, 1.0, mouth);
            } else { // the sun, still cool enough to look at
              c = mix(uShine * vec3(1.0, 1.12, 1.35), uShine, smoothstep(0.0, 1.0, r)) * 1.06;
              alpha = mix((0.62 * exp(-1.7 * max(0.0, r - 1.0)) + 0.1) * out_, 1.0, in_);
              c = mix(uShine, c, in_);
            }
            gl_FragColor = vec4(c, clamp(alpha, 0.0, 1.0));
            #include <tonemapping_fragment>
            #include <colorspace_fragment>
          }`,
      }),
    );
    this.face.renderOrder = -5;

    const side = [[0.01, 1.02], [0.2, 1.02], [0.42, 0.93], [0.55, 0.72], [0.62, 0.3], [0.72, -0.2], [0.9, -0.62], [1.1, -0.86], [1.12, -0.98], [1, -0.98], [0.86, -0.72]].map(([x, y]) => new Vector2(x, y));
    const bell = new Kit().add(new LatheGeometry(side, 28), '#b98542', [0, 0, 0]);
    for (const [y, r] of [[-0.83, 1.09], [0.62, 0.6]] as const) bell.hoop('#c59a55', r, 0.03, [0, y, 0], [Math.PI / 2, 0, 0]);
    bell.ball('#3a2c1c', 0.17, [0, -1.06, 0]).box('#2b2019', 0.3, 0.5, 0.3, [0, 0.98, 0]).box('#2b2019', 5, 0.3, 0.4, [0, 1.4, 0]);
    this.bell = piece(bell);

    // The king's own: orange and black, as he likes everything.
    const shield = new Kit().tube('#2a2530', 1, 1, 0.14, [0, 0, -0.1], 40, [Math.PI / 2, 0, 0]).tube('#14101a', 0.8, 0.8, 0.06, [0, 0, 0.02], 36, [Math.PI / 2, 0, 0]).hoop('#8d6a33', 0.97, 0.06, [0, 0, 0.04]).hoop('#8d6a33', 0.79, 0.025, [0, 0, 0.06]);
    for (let i = 0; i < 16; i++) {
      const a = (i * Math.PI) / 8;
      shield.ball(i % 2 ? '#d9651a' : '#8d6a33', 0.055, [Math.cos(a) * 0.885, Math.sin(a) * 0.885, 0.06]);
    }
    this.shield = piece(shield);
    this.disc.add(this.face, this.bell, this.shield);
  }

  paint(high: string, shine: string, stars: number, clouds: number, disc: Disc) {
    this.u.uHigh.value.set(high);
    this.u.uShine.value.set(shine);
    this.u.uNight.value.set(stars, clouds);
    this.u.uKind.value = KINDS.indexOf(disc);
    this.kind = disc;
    this.bell.visible = disc === 'bell';
    this.shield.visible = disc === 'shield';
  }
  /** A slap, or something louder: it rings. */
  beat(much: number) {
    this.u.uBeat.value = Math.min(1, this.u.uBeat.value + much);
    this.swing = Math.min(1.6, this.swing + much);
  }
  update(dt: number, time: number) {
    this.u.uBeat.value *= Math.exp(-dt * 5);
    this.swing *= Math.exp(-dt * 0.9);
    // The count does not swing, so the bell hardly does.
    this.bell.rotation.x = this.swing * 0.2 * Math.sin(time * 4.4);
    this.shield.rotation.y = 0.12 * Math.sin(time * 0.5) + this.swing * 0.1 * Math.sin(time * 21);
    this.disc.rotation.z = this.kind === 'bell' ? this.swing * 0.05 * Math.sin(time * 4.4 + 0.5) : 0;
  }
}
