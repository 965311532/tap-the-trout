// The black water everything stands in: a mirror with real little waves. And the veil: the same water, when it closes over
// the camera on the way down from one place to the next.
import { ClampToEdgeWrapping, Color, DataTexture, DataUtils, HalfFloatType, LinearFilter, Mesh, PlaneGeometry, RGFormat, ShaderMaterial, Vector4, type Object3D } from 'three';
import { Reflector } from 'three/addons/objects/Reflector.js';
import { air, FLOOR, NOISE } from './matter';

const COLS = 128;
const ROWS = 96;
const CELL = 0.115;
const WIDE = COLS * CELL;
const LONG = ROWS * CELL;

export class Water {
  readonly mesh: Reflector;
  private height = new Float32Array(COLS * ROWS);
  private speed = new Float32Array(COLS * ROWS);
  private readonly slopes = new Uint16Array(COLS * ROWS * 2);
  private readonly texture: DataTexture;
  private readonly area = new Vector4(-WIDE / 2, 0.6 - LONG / 2, 1 / WIDE, 1 / LONG);
  private readonly deep = { value: new Color() };
  private readonly mirror = { value: 0 };
  /** Whether it reflects yet. */
  clear = false;
  private left = 0;
  private still = 1e3;

  constructor() {
    this.texture = new DataTexture(this.slopes, COLS, ROWS, RGFormat, HalfFloatType);
    this.texture.minFilter = this.texture.magFilter = LinearFilter;
    this.texture.wrapS = this.texture.wrapT = ClampToEdgeWrapping;
    this.texture.needsUpdate = true;
    this.mesh = new Reflector(new PlaneGeometry(170, 130), {
      clipBias: 0.001,
      shader: {
        name: 'Water',
        uniforms: { color: { value: null }, tDiffuse: { value: null }, textureMatrix: { value: null } },
        vertexShader: `uniform mat4 textureMatrix; varying vec4 vMirror; varying vec3 vAt;
          void main() {
            vMirror = textureMatrix * vec4(position, 1.0);
            vec4 w = modelMatrix * vec4(position, 1.0);
            vAt = w.xyz;
            gl_Position = projectionMatrix * viewMatrix * w;
          }`,
        fragmentShader: `uniform sampler2D tDiffuse, uWaves; uniform vec4 uArea, uThick; uniform float uTime, uMirror;
          uniform vec3 uDeep, uFog, uMoon; uniform vec4 uLamp[3]; uniform vec3 uGlow[3];
          varying vec4 vMirror; varying vec3 vAt;
          // Smooth between the cells, so that rings stay round up close.
          vec2 wave(vec2 uv) {
            vec2 size = vec2(${COLS}.0, ${ROWS}.0);
            vec2 p = uv * size + 0.5, i = floor(p), f = p - i;
            return texture2D(uWaves, (i + f * f * (3.0 - 2.0 * f) - 0.5) / size).rg;
          }
          void main() {
            vec2 uv = (vAt.xz - uArea.xy) * uArea.zw;
            vec2 rim = smoothstep(vec2(0.0), vec2(0.12), uv) * smoothstep(vec2(0.0), vec2(0.12), 1.0 - uv);
            vec2 slope = wave(uv) * rim.x * rim.y;
            vec2 p = vAt.xz;
            slope += 0.012 * vec2(sin(p.x * 1.7 + p.y * 0.9 + uTime * 0.9) + sin(p.y * 2.9 - p.x * 0.6 - uTime * 1.1), sin(p.y * 2.1 - uTime * 0.8 + p.x * 0.7) + sin(p.x * 2.6 + p.y * 1.1 + uTime * 0.7));
            vec3 n = normalize(vec3(-slope.x, 1.0, -slope.y));
            vec3 toEye = cameraPosition - vAt;
            float far = length(toEye);
            vec3 v = toEye / far;
            float fresnel = 0.1 + 0.9 * pow(1.0 - max(dot(n, v), 0.0), 3.0);
            vec4 at = vMirror;
            at.xy += vec2(slope.x * 0.3, slope.y * 0.75) * at.w * min(1.0, 14.0 / far);
            vec3 mirror = mix(uDeep, texture2DProj(tDiffuse, at).rgb, uMirror);
            vec3 c = mix(uDeep, mirror, clamp(fresnel * 1.25 + 0.12, 0.0, 0.86));
            // The crests of the waves catch the moon and the lamps.
            float crest = smoothstep(0.03, 0.28, length(slope));
            c += uMoon * 0.05 * crest;
            for (int i = 0; i < 3; i++) {
              if (uGlow[i].r == 0.0) continue;
              vec3 d = uLamp[i].xyz - vAt;
              float k = clamp(1.0 - length(d) / uLamp[i].w, 0.0, 1.0);
              c += uGlow[i] * k * k * (0.012 + 0.09 * crest);
            }
            c = mix(c, uFog, max(1.0 - exp(-far * uThick.x), uThick.y * smoothstep(13.0, 34.0, far)));
            gl_FragColor = vec4(c, 1.0);
            #include <tonemapping_fragment>
            #include <colorspace_fragment>
          }`,
      },
    });
    // (Reflector copies what it is given; these have to stay the shared ones.)
    Object.assign((this.mesh.material as ShaderMaterial).uniforms, { uWaves: { value: this.texture }, uArea: { value: this.area }, uDeep: this.deep, uMirror: this.mirror, uThick: air.uThick, uTime: air.uTime, uFog: air.uFog, uMoon: air.uMoon, uLamp: air.uLamp, uGlow: air.uGlow });
    this.mesh.rotation.x = -Math.PI / 2;
    this.mesh.position.set(0, FLOOR, -35);
    this.mesh.frustumCulled = false;
  }
  /** What the mirror leaves out: words. */
  without(...things: Object3D[]) {
    const draw = this.mesh.onBeforeRender;
    this.mesh.onBeforeRender = (...how) => {
      if (!this.clear) return;
      const shown = things.filter((o) => o.visible);
      for (const o of shown) o.visible = false;
      draw.apply(this.mesh, how);
      for (const o of shown) o.visible = true;
    };
  }
  paint(deep: string) {
    this.deep.value.set(deep);
  }

  /** The mirror, this many pixels large. */
  resize(width: number, height: number) {
    this.mesh.getRenderTarget().setSize(Math.max(1, Math.round(width)), Math.max(1, Math.round(height)));
  }

  /** Something touches the water: a dip of this size, with its water pushed up around it. */
  disturb(x: number, z: number, radius: number, depth: number) {
    const cx = (x - this.area.x) / CELL;
    const cz = (z - this.area.y) / CELL;
    const r = Math.max(1.3, radius / CELL);
    const reach = Math.ceil(r * 2.6);
    this.still = 0;
    for (let j = Math.max(1, Math.floor(cz) - reach); j <= Math.min(ROWS - 2, Math.floor(cz) + reach); j++)
      for (let i = Math.max(1, Math.floor(cx) - reach); i <= Math.min(COLS - 2, Math.floor(cx) + reach); i++) {
        const q = ((i + 0.5 - cx) ** 2 + (j + 0.5 - cz) ** 2) / (r * r);
        this.height[j * COLS + i]! -= depth * (1 - q) * Math.exp(-q);
      }
  }

  update(dt: number) {
    if (this.clear) this.mirror.value = Math.min(1, this.mirror.value + dt * 2);
    if (this.still > 240) return;
    this.left = Math.min(this.left + dt, 0.05);
    let moved = false;
    while (this.left >= 1 / 60) {
      this.left -= 1 / 60;
      this.ripple();
      moved = true;
    }
    if (moved) this.upload();
  }

  private ripple() {
    const { height: h, speed: s } = this;
    for (let j = 1; j < ROWS - 1; j++) {
      const row = j * COLS;
      for (let i = row + 1; i < row + COLS - 1; i++) s[i] = (s[i]! + 0.2 * (h[i - 1]! + h[i + 1]! + h[i - COLS]! + h[i + COLS]! - 4 * h[i]!)) * 0.986;
    }
    let most = 0;
    for (let j = 1; j < ROWS - 1; j++) {
      const row = j * COLS;
      for (let i = row + 1; i < row + COLS - 1; i++) {
        const v = (h[i]! + s[i]!) * 0.9985;
        h[i] = v;
        if (v > most) most = v;
      }
    }
    this.still = most < 0.0004 ? this.still + 1 : 0;
  }

  private upload() {
    const h = this.height;
    const k = 1 / (2 * CELL);
    for (let j = 1; j < ROWS - 1; j++)
      for (let i = 1; i < COLS - 1; i++) {
        const c = j * COLS + i;
        this.slopes[c * 2] = DataUtils.toHalfFloat((h[c + 1]! - h[c - 1]!) * k);
        this.slopes[c * 2 + 1] = DataUtils.toHalfFloat((h[c + COLS]! - h[c - COLS]!) * k);
      }
    this.texture.needsUpdate = true;
  }
}

/** Water over the eye. `over`: 0 none, 1 all of it. */
export class Veil {
  readonly mesh: Mesh;
  private readonly u = { uOver: { value: 0 }, uTime: air.uTime, uTint: { value: new Color() }, uShape: { value: 0.5 } };
  constructor() {
    this.mesh = new Mesh(
      new PlaneGeometry(2, 2),
      new ShaderMaterial({
        transparent: true,
        depthTest: false,
        depthWrite: false,
        uniforms: this.u,
        vertexShader: 'varying vec2 p; void main() { p = position.xy * 0.5 + 0.5; gl_Position = vec4(position.xy, 0.0, 1.0); }',
        fragmentShader: `varying vec2 p; uniform float uOver, uTime, uShape; uniform vec3 uTint;
          ${NOISE}
          void main() {
            vec2 q = vec2(p.x * uShape, p.y);
            float line = uOver * 1.24 - 0.12 + 0.022 * sin(q.x * 9.0 + uTime * 3.0) + 0.012 * sin(q.x * 21.0 - uTime * 4.0);
            float under = smoothstep(-0.002, 0.002, line - p.y);
            float foam = smoothstep(0.016, 0.0, abs(line - p.y));
            vec3 c = uTint * mix(0.25, 1.5, smoothstep(0.55, 0.0, line - p.y));
            // Bubbles, on their way up.
            for (int k = 0; k < 2; k++) {
              vec2 s = vec2(q.x, p.y - uTime * (0.5 + 0.3 * float(k))) * (k == 0 ? 9.0 : 17.0), i = floor(s);
              float h = hash(i + float(k) * 7.0);
              float d = length(fract(s) - 0.5 - 0.25 * vec2(sin(uTime * 3.0 + h * 40.0), 0.0));
              float size = 0.05 + 0.13 * fract(h * 13.0);
              c += uTint * 2.2 * step(0.72, h) * smoothstep(0.035, 0.0, abs(d - size));
            }
            c += uTint * 4.0 * foam;
            gl_FragColor = vec4(c, max(under * 0.985, foam * 0.8));
            #include <colorspace_fragment>
          }`,
      }),
    );
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 90;
    this.mesh.visible = false;
  }
  set(over: number, tint: Color, aspect: number) {
    this.mesh.visible = over > 0;
    this.u.uOver.value = over;
    this.u.uShape.value = aspect;
    this.u.uTint.value.copy(tint);
  }
}
