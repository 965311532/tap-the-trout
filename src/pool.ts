// The still pool under the trout: a mirror whose surface carries real little waves.
import { BackSide, ClampToEdgeWrapping, Color, DataTexture, DataUtils, HalfFloatType, LinearFilter, Mesh, PlaneGeometry, RGFormat, ShaderMaterial, SphereGeometry, Vector4 } from 'three';
import { Reflector } from 'three/addons/objects/Reflector.js';

/** What the air looks like in a direction; the pool fades into it far away. */
const HAZE = [0.835, 0.915, 0.895] as const;
export const haze = new Color(...HAZE);
export const AIR = /* glsl */ `
vec3 air(float up) {
  vec3 haze = vec3(${HAZE.join(', ')});
  vec3 high = vec3(0.56, 0.755, 0.775);
  return mix(haze, high, smoothstep(-0.02, 0.42, up));
}`;

const COLS = 168;
const ROWS = 112;
const CELL = 0.0875;
const WIDE = COLS * CELL;
const LONG = ROWS * CELL;

export function createSky() {
  const sky = new Mesh(
    new SphereGeometry(60, 24, 16),
    new ShaderMaterial({
      side: BackSide,
      depthWrite: false,
      vertexShader: `varying vec3 d; varying vec4 screen;
        void main() {
          d = position;
          gl_Position = projectionMatrix * viewMatrix * vec4(position + cameraPosition, 1.0);
          screen = gl_Position;
        }`,
      fragmentShader: `varying vec3 d; ${AIR}
        void main() { gl_FragColor = vec4(air(normalize(d).y), 1.0);
        #include <colorspace_fragment>
        }`,
    }),
  );
  sky.renderOrder = -10;
  sky.frustumCulled = false;
  return sky;
}

export class Pool {
  readonly mesh: Reflector;
  private height = new Float32Array(COLS * ROWS);
  private speed = new Float32Array(COLS * ROWS);
  private readonly slopes = new Uint16Array(COLS * ROWS * 2);
  private readonly texture: DataTexture;
  private readonly uniforms: Record<string, { value: unknown }>;
  private left = 0;
  private still = 0;

  constructor(samples: number) {
    this.texture = new DataTexture(this.slopes, COLS, ROWS, RGFormat, HalfFloatType);
    this.texture.minFilter = this.texture.magFilter = LinearFilter;
    this.texture.wrapS = this.texture.wrapT = ClampToEdgeWrapping;
    this.mesh = new Reflector(new PlaneGeometry(160, 90), {
      multisample: samples,
      clipBias: 0.001,
      shader: {
        name: 'Pool',
        uniforms: {
          color: { value: null },
          tDiffuse: { value: null },
          textureMatrix: { value: null },
          uWaves: { value: null },
          uArea: { value: new Vector4(-WIDE / 2, -LONG / 2, 1 / WIDE, 1 / LONG) },
          uTime: { value: 0 },
          uNight: { value: 0 },
          uGlow: { value: new Color() },
          uDeep: { value: new Color('#2f8d95') },
          uShade: { value: new Vector4() },
        },
        vertexShader: `uniform mat4 textureMatrix; varying vec4 vMirror; varying vec3 vWorld;
          void main() {
            vMirror = textureMatrix * vec4(position, 1.0);
            vec4 w = modelMatrix * vec4(position, 1.0);
            vWorld = w.xyz;
            gl_Position = projectionMatrix * viewMatrix * w;
          }`,
        fragmentShader: `uniform sampler2D tDiffuse; uniform sampler2D uWaves;
          uniform vec4 uArea; uniform float uTime; uniform vec3 uDeep; uniform vec4 uShade;
          uniform float uNight; uniform vec3 uGlow;
          varying vec4 vMirror; varying vec3 vWorld;
          ${AIR}
          // Smooth between the cells, so that rings stay round up close.
          vec2 wave(vec2 uv) {
            vec2 size = vec2(${COLS}.0, ${ROWS}.0);
            vec2 p = uv * size - 0.5;
            vec2 i = floor(p), f = p - i;
            vec2 w0 = f * f * f / 6.0, w3 = (1.0 - f) * (1.0 - f) * (1.0 - f) / 6.0;
            vec2 w1 = (4.0 - 6.0 * f * f + 3.0 * f * f * f) / 6.0;
            vec2 g0 = w3 + w1, g1 = 1.0 - g0;
            vec2 h0 = (i - 0.5 + w1 / g0) / size, h1 = (i + 1.5 + w0 / g1) / size;
            return g0.y * (g0.x * texture2D(uWaves, h0).rg + g1.x * texture2D(uWaves, vec2(h1.x, h0.y)).rg)
                 + g1.y * (g0.x * texture2D(uWaves, vec2(h0.x, h1.y)).rg + g1.x * texture2D(uWaves, h1).rg);
          }
          void main() {
            vec2 uv = (vWorld.xz - uArea.xy) * uArea.zw;
            vec2 rim = smoothstep(vec2(0.0), vec2(0.12), uv) * smoothstep(vec2(0.0), vec2(0.12), 1.0 - uv);
            vec2 slope = wave(uv) * rim.x * rim.y;
            vec2 p = vWorld.xz;
            slope += 0.011 * vec2(sin(p.x * 1.7 + p.y * 0.9 + uTime * 0.9) + sin(p.y * 2.9 - p.x * 0.6 - uTime * 1.1), sin(p.y * 2.1 - uTime * 0.8 + p.x * 0.7) + sin(p.x * 2.6 + p.y * 1.1 + uTime * 0.7));
            vec3 n = normalize(vec3(-slope.x, 1.0, -slope.y));
            vec3 toEye = cameraPosition - vWorld;
            float far = length(toEye);
            vec3 v = toEye / far;
            float facing = max(dot(n, v), 0.0);
            float fresnel = 0.05 + 0.95 * pow(1.0 - facing, 4.0);
            vec4 at = vMirror;
            at.xy += vec2(slope.x * 0.3, slope.y * 0.75) * at.w * min(1.0, 14.0 / far);
            vec3 mirror = texture2DProj(tDiffuse, at).rgb;
            // The body of the water: lighter where a wave lets light through.
            vec3 deep = uDeep * (0.86 + 0.5 * smoothstep(9.0, 22.0, far)) + vec3(0.10, 0.17, 0.16) * clamp(slope.y * 1.6 + slope.x * 0.7, -0.5, 1.0);
            vec2 under = (p - uShade.xy) / vec2(3.6, 1.5);
            deep *= 1.0 - uShade.z * exp(-dot(under, under) * 1.4);
            vec3 c = mix(deep, mirror, clamp(fresnel * 1.12 + 0.12, 0.0, 0.9));
            vec3 r = reflect(-v, n);
            c += vec3(1.0, 0.98, 0.93) * 0.9 * pow(max(dot(r, normalize(vec3(-0.35, 0.42, -0.84))), 0.0), 240.0);
            c = mix(c, air(0.0), smoothstep(15.0, 40.0, far));
            float alpha = 0.93;
            if (uNight > 0.0) {
              // From the painted shore towards us. Deep water, broken moonlight and luminous wave crests.
              float depth = 1.0 - vMirror.y / vMirror.w - 0.47;
              float luminous = smoothstep(0.012, 0.12, length(slope));
              vec3 lake = vec3(0.002, 0.005, 0.023) + uGlow * (0.022 + 0.35*luminous);
              lake += mirror * (0.55 - 0.33*smoothstep(0.0, 0.35, depth));
              c = mix(c, lake, uNight);
              alpha = mix(alpha, 0.97*smoothstep(0.0, 0.008, depth), uNight);
            }
            gl_FragColor = vec4(c, alpha);
            #include <colorspace_fragment>
          }`,
      },
    });
    const material = this.mesh.material as ShaderMaterial;
    material.transparent = true;
    this.uniforms = material.uniforms;
    this.uniforms.uWaves!.value = this.texture;
    this.mesh.rotation.x = -Math.PI / 2;
    this.mesh.renderOrder = 5;
  }

  night(amount: number, colour: Color) {
    this.uniforms.uNight!.value = amount;
    this.uniforms.uGlow!.value = colour;
  }

  /** Middle of the area with waves, under the trout. */
  place(y: number, z: number) {
    this.mesh.position.set(0, y, 0);
    (this.uniforms.uArea!.value as Vector4).set(-WIDE / 2, z - LONG / 2, 1 / WIDE, 1 / LONG);
  }

  resize(width: number, height: number) {
    this.mesh.getRenderTarget().setSize(Math.max(1, Math.round(width)), Math.max(1, Math.round(height)));
  }

  shade(x: number, z: number, strength: number) {
    (this.uniforms.uShade!.value as Vector4).set(x, z, strength, 0);
  }

  /** Something touches the water: a dip of this size, with its water pushed up around it. */
  disturb(x: number, z: number, radius: number, depth: number) {
    const area = this.uniforms.uArea!.value as Vector4;
    const cx = (x - area.x) / CELL;
    const cz = (z - area.y) / CELL;
    const r = Math.max(1.3, radius / CELL);
    const reach = Math.ceil(r * 2.6);
    this.still = 0;
    for (let j = Math.max(1, Math.floor(cz) - reach); j <= Math.min(ROWS - 2, Math.floor(cz) + reach); j++)
      for (let i = Math.max(1, Math.floor(cx) - reach); i <= Math.min(COLS - 2, Math.floor(cx) + reach); i++) {
        const q = ((i + 0.5 - cx) ** 2 + (j + 0.5 - cz) ** 2) / (r * r);
        this.height[j * COLS + i]! -= depth * (1 - q) * Math.exp(-q);
      }
  }

  update(dt: number, time: number) {
    this.uniforms.uTime!.value = time;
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
      for (let i = row + 1; i < row + COLS - 1; i++) s[i] = (s[i]! + 0.26 * (h[i - 1]! + h[i + 1]! + h[i - COLS]! + h[i + COLS]! - 4 * h[i]!)) * 0.986;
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
