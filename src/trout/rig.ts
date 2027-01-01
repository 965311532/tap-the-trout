// How the trout's skin follows its bones, on the graphics card. motion.ts moves the bones; this bends the surfaces.
// Order: jaw and gill covers, finger dents, girth, then the spine. Fins turn about their own root first.
import { Vector4, type IUniform, type WebGLProgramParametersWithUniforms } from 'three';
import { FINS, HINGE, SNOUT, TAIL } from './shape';
import { toWorld } from './mesh';

export const NODES = 32;
export const DENTS = 8;
export const FIN_SLOTS = FINS.length * 2;
export const FROM = toWorld(SNOUT, 0, 0)[0];
export const LENGTH = toWorld(TAIL, 0, 0)[0] - FROM;

const list = (n: number) => Array.from({ length: n }, () => new Vector4());
export const createRig = () => ({
  /** Place of each spine node; w is how thick the body is there (1 at rest). */
  uSpine: { value: list(NODES) },
  /** How each node is turned, as a quaternion. */
  uTurn: { value: list(NODES).map((v) => v.set(0, 0, 0, 1)) },
  /** x, y of a finger on the resting body, depth, side (1 near, -1 far). */
  uDent: { value: list(DENTS).map((v) => v.set(0, 0, 0, 1)) },
  /** Per fin: angle at the root, further angle towards the tip, fold (+ back, - spread), ripple. */
  uFin: { value: list(FIN_SLOTS) },
  /** Jaw angle, gill-cover flare, eye bulge, time. */
  uFace: { value: new Vector4() },
  /** Where it looks (x, y), pupil size, wetness of the look. */
  uGaze: { value: new Vector4(0, 0, 0.56, 0) },
});
export type Rig = ReturnType<typeof createRig>;

const [hingeX, hingeY] = toWorld(HINGE[0], HINGE[1], 0);
const f = (n: number) => n.toFixed(4);

const HEAD = /* glsl */ `
attribute vec4 rig;
uniform vec4 uSpine[${NODES}];
uniform vec4 uTurn[${NODES}];
uniform vec4 uFace;
vec3 turned(vec4 q, vec3 v) { return v + 2.0 * cross(q.xyz, cross(q.xyz, v) + q.w * v); }
/** Smooth curve through the nodes; returns place and girth, and how the girth changes along the body. */
vec4 spineAt(float s, out vec4 q, out float slope) {
  float x = clamp(s, 0.0, 1.0) * ${f(NODES - 1)};
  int i = int(min(floor(x), ${f(NODES - 2)}));
  float t = x - float(i);
  vec4 a = uSpine[max(i - 1, 0)], b = uSpine[i], c = uSpine[i + 1], d = uSpine[min(i + 2, ${NODES - 1})];
  if (i == 0) a = 2.0 * b - c;
  if (i == ${NODES - 2}) d = 2.0 * c - b;
  q = normalize(mix(uTurn[i], uTurn[i + 1], t));
  slope = 0.5 * ((c.w - a.w) + 2.0 * t * (2.0 * a.w - 5.0 * b.w + 4.0 * c.w - d.w) + 3.0 * t * t * (3.0 * b.w - a.w - 3.0 * c.w + d.w)) * ${f((NODES - 1) / LENGTH)};
  return 0.5 * (2.0 * b + (c - a) * t + (2.0 * a - 5.0 * b + 4.0 * c - d) * t * t + (3.0 * b - a - 3.0 * c + d) * t * t * t);
}
void hang(float s, vec3 fromSpine, inout vec3 p, inout vec3 n) {
  vec4 q; float slope;
  vec4 c = spineAt(s, q, slope);
  n = normalize(turned(q, n));
  p = c.xyz + turned(q, fromSpine);
}
float restX(float s) { return ${f(FROM)} + ${f(LENGTH)} * s; }
`;

const BODY = /* glsl */ `
uniform vec4 uDent[${DENTS}];
void pose(inout vec3 p, inout vec3 n) {
  float side = p.z < 0.0 ? -1.0 : 1.0;
  // Jaw: turns about its hinge.
  float a = uFace.x * rig.y;
  vec2 arm = p.xy - vec2(${f(hingeX)}, ${f(hingeY)});
  float ca = cos(a), sa = sin(a);
  p.xy = vec2(${f(hingeX)}, ${f(hingeY)}) + vec2(arm.x * ca - arm.y * sa, arm.x * sa + arm.y * ca);
  n.xy = vec2(n.x * ca - n.y * sa, n.x * sa + n.y * ca);
  p.z += side * uFace.y * rig.z;
  // Fingers: a hollow with a raised rim.
  vec3 push = vec3(0.0);
  vec3 lean = vec3(0.0);
  for (int i = 0; i < ${DENTS}; i++) {
    vec4 d = uDent[i];
    if (d.z == 0.0) continue;
    vec2 off = p.xy - d.xy;
    float r = dot(off, off) * 9.0;
    if (r > 9.0) continue;
    float facing = smoothstep(-0.35, 0.45, n.z * d.w) * d.z * exp(-r);
    push -= n * facing * (1.0 - r * 0.8);
    lean += vec3(off, 0.0) * facing * (1.8 - 0.8 * r) * 18.0;
  }
  // Never through to the other side: the thin end of the body swings instead of denting.
  float give = min(1.0, 0.8 * abs(p.z) / max(length(push), 0.0001));
  p += push * give;
  lean *= give;
  n = normalize(n - lean + n * dot(n, lean));
  vec4 q; float slope;
  vec4 c = spineAt(rig.x, q, slope);
  vec3 o = vec3(p.x - restX(rig.x), p.yz * c.w);
  n = normalize(vec3(n.x - slope * length(p.yz), n.yz));
  p = c.xyz + turned(q, o);
  n = turned(q, n);
}
`;

const FIN = /* glsl */ `
attribute vec3 root;
uniform vec4 uFin[${FIN_SLOTS}];
const vec3 BEND[${FINS.length}] = vec3[](${FINS.map((v) => `vec3(${v.bend.map(f).join(',')})`).join(',')});
void pose(inout vec3 p, inout vec3 n) {
  int number = int(rig.z);
  bool far = fract(rig.z) > 0.25;
  vec4 m = uFin[number * 2 + (far ? 1 : 0)];
  vec3 bend = BEND[number];
  if (far) bend.z = -bend.z;
  vec3 ray = p - root;
  float along = length(ray);
  vec3 d = along > 0.0001 ? ray / along : vec3(1.0, 0.0, 0.0);
  d = normalize(d + vec3(m.z, 0.0, 0.0) * rig.y);
  vec3 b = normalize(bend - d * dot(bend, d));
  float a = rig.y;
  // The free edge ripples, later towards the tail and the tips.
  float ripple = m.w * sin(uFace.w * 9.0 - a * 2.6 - rig.w * 4.5 + float(number)) * a;
  float curl = m.y * a + ripple;
  float angle = m.x + curl * 0.5;
  float shorter = 1.0 - curl * curl / 24.0;
  vec3 out_ = d * cos(angle) + b * sin(angle);
  float face = dot(n, b) < 0.0 ? -1.0 : 1.0;
  n = face * (b * cos(m.x + curl) - d * sin(m.x + curl));
  vec4 q; float slope;
  vec4 c = spineAt(rig.x, q, slope);
  vec3 o = vec3(root.x - restX(rig.x), root.yz * c.w) + out_ * along * shorter;
  p = c.xyz + turned(q, o);
  n = turned(q, n);
}
`;

const EYE = /* glsl */ `
void pose(inout vec3 p, inout vec3 n) {
  vec4 q; float slope;
  vec4 c = spineAt(rig.x, q, slope);
  vec3 o = vec3(p.x - restX(rig.x), p.y * c.w, p.z * c.w + rig.w * uFace.z);
  p = c.xyz + turned(q, o);
  n = turned(q, n);
}
`;

const POSES = { body: BODY, fin: FIN, eye: EYE };

export const poseShader = (part: keyof typeof POSES) => HEAD + POSES[part];

/** Teaches one of three's materials to follow the rig. */
export function follow(shader: WebGLProgramParametersWithUniforms, rig: Rig, part: keyof typeof POSES, more: Record<string, IUniform> = {}) {
  Object.assign(shader.uniforms, rig, more);
  shader.vertexShader = shader.vertexShader
    .replace('#include <common>', `#include <common>\n${poseShader(part)}`)
    .replace('#include <beginnormal_vertex>', 'vec3 objectNormal = normal;\nvec3 posed = position;\npose(posed, objectNormal);')
    .replace('#include <begin_vertex>', 'vec3 transformed = posed;');
}

/** The same bends for what only leaves a shadow. */
export function shade(shader: WebGLProgramParametersWithUniforms, rig: Rig, part: keyof typeof POSES) {
  Object.assign(shader.uniforms, rig);
  shader.vertexShader = shader.vertexShader
    .replace('#include <common>', `#include <common>\n${poseShader(part)}`)
    .replace('#include <begin_vertex>', 'vec3 transformed = position;\nvec3 bent = normal;\npose(transformed, bent);');
}
