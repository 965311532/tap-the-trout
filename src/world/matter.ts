// Stone, mist and lamplight. Everything that stands in the water is drawn by one small shader: masonry worked out on the
// graphics card, a moon, up to three lamps, and air that gets thicker with distance and close to the water.
import { Color, Mesh, ShaderMaterial, Vector3, Vector4, type BufferGeometry } from 'three';
import type { Kit } from './kit';

/** Height of the water. */
export const FLOOR = -2.3;
export const LAMPS = 3;

/** The air and the light of the place, shared by everything in it. */
export const air = {
  uTime: { value: 0 },
  uMoonAt: { value: new Vector3(-0.4, 0.7, 0.5).normalize() },
  uMoon: { value: new Color() },
  uAbove: { value: new Color() },
  uBelow: { value: new Color() },
  uFog: { value: new Color() },
  /** How thick the air is, and the mist on the water. */
  uThick: { value: new Vector4(0.02, 0.5, 0, 0) },
  /** Where a lamp is and how far it reaches; its light. */
  uLamp: { value: Array.from({ length: LAMPS }, () => new Vector4(0, 0, 0, 1)) },
  uGlow: { value: Array.from({ length: LAMPS }, () => new Color(0, 0, 0)) },
  /** What is lit later: 0 dark, 1 lit. What is lit from the start: the same. */
  uLit: { value: 0 },
  uCandles: { value: 1 },
};

export const NOISE = /* glsl */ `
float hash(vec2 p) { vec3 q = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973)); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y);
}`;

const material = new ShaderMaterial({
  vertexColors: true,
  uniforms: air,
  vertexShader: `attribute float kind;
    varying vec3 vAt, vFace, vPaint; varying float vKind;
    void main() {
      vec4 w = modelMatrix * vec4(position, 1.0);
      vAt = w.xyz; vFace = mat3(modelMatrix) * normal; vPaint = color; vKind = kind;
      gl_Position = projectionMatrix * viewMatrix * w;
    }`,
  fragmentShader: `uniform float uTime, uLit, uCandles;
    uniform vec3 uMoonAt, uMoon, uAbove, uBelow, uFog; uniform vec4 uThick;
    uniform vec4 uLamp[${LAMPS}]; uniform vec3 uGlow[${LAMPS}];
    varying vec3 vAt, vFace, vPaint; varying float vKind;
    ${NOISE}
    void main() {
      vec3 n = normalize(vFace);
      if (!gl_FrontFacing) n = -n;
      vec3 eye = cameraPosition - vAt;
      float far = length(eye);
      vec3 c = vPaint;
      float fog = 1.0 - exp(-far * uThick.x);
      if (vKind > 1.5) {
        // A flame is never still.
        float flicker = 0.86 + 0.14 * sin(uTime * 9.0 + vAt.x * 7.0 + 3.0 * sin(uTime * 2.3 + vAt.z));
        float on = vKind > 2.5 ? uLit : uCandles;
        c = mix(vec3(0.01, 0.01, 0.03), c * 1.6 * flicker, on);
        fog *= mix(1.0, 0.45, on);
      } else {
        float wet = smoothstep(1.7, 0.0, vAt.y - ${FLOOR.toFixed(1)});
        if (vKind > 0.2 && vKind < 0.5) {
          vec2 uv = abs(vFace.y) > 0.65 ? vAt.xz : vAt.xy + vAt.z;
          c *= 0.62 + 0.3 * noise(uv * 1.1) + 0.4 * noise(uv * 5.0);
          c = mix(c, c * vec3(0.42, 0.85, 0.55), 0.7 * smoothstep(0.5, 0.8, noise(uv * 0.8 + 9.0) + 0.2 * wet));
        } else if (vKind > 0.5) {
          // Courses of stone, no two alike, with moss in the joints. From far away only their colour is left.
          vec2 uv = abs(n.y) > 0.65 ? vAt.xz : abs(n.x) > abs(n.z) ? vAt.zy : vAt.xy;
          float near = 1.0 - smoothstep(20.0, 46.0, far);
          vec2 b = uv / vec2(1.5, 0.72);
          float row = floor(b.y);
          b.x += 0.5 * mod(row, 2.0) + 0.35 * hash(vec2(row, 3.0));
          vec2 f = fract(b);
          vec2 edge = min(f, 1.0 - f) * vec2(1.5, 0.72);
          float joint = smoothstep(0.02, 0.085, min(edge.x, edge.y));
          float grain = noise(uv * 2.6);
          c *= mix(1.0, (0.66 + 0.6 * hash(floor(b))) * (0.34 + 0.66 * joint), near) * (0.6 + 0.8 * grain);
          c += c * near * joint * smoothstep(0.14, 0.05, (1.0 - f.y) * 0.72);
          float moss = smoothstep(0.5, 0.78, noise(uv * 0.55 + 9.0) + 0.2 * wet + 0.18 * (1.0 - joint));
          c = mix(c, c * vec3(0.42, 0.85, 0.55), moss * 0.7);
        }
        c *= 1.0 - 0.45 * wet;
        vec3 v = eye / far;
        vec3 light = mix(uBelow, uAbove, n.y * 0.5 + 0.5) + uMoon * max(dot(n, uMoonAt), 0.0);
        // The moon is behind: edges catch it.
        light += uMoon * 0.55 * pow(1.0 - max(dot(n, v), 0.0), 3.0) * smoothstep(-0.3, 0.4, n.y + 0.3);
        vec3 shine = uMoon * pow(max(dot(n, normalize(uMoonAt + v)), 0.0), 40.0) * (0.12 + 0.6 * wet);
        for (int i = 0; i < ${LAMPS}; i++) {
          vec3 d = uLamp[i].xyz - vAt;
          float r = length(d);
          float k = clamp(1.0 - r / uLamp[i].w, 0.0, 1.0);
          if (k * uGlow[i].r == 0.0) continue;
          k *= k;
          light += uGlow[i] * k * max(dot(n, d / r) * 0.8 + 0.2, 0.0);
          shine += uGlow[i] * k * pow(max(dot(n, normalize(d / r + v)), 0.0), 30.0) * 0.25;
        }
        c = c * light + shine;
      }
      float mist = uThick.y * exp(-max(0.0, vAt.y - ${FLOOR.toFixed(1)}) * 0.42) * smoothstep(11.0, 30.0, far);
      c = mix(c, uFog, clamp(max(fog, mist), 0.0, 1.0));
      gl_FragColor = vec4(c, 1.0);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
});

/** One solid piece. */
export function piece(kit: Kit | BufferGeometry) {
  const mesh = new Mesh('done' in kit ? kit.done() : kit, material);
  mesh.frustumCulled = false;
  return mesh;
}
export const stuff = material;
