// What the world is made of: flat colour under one hard light, and rubber. Every slap sends a ring through the ground and
// whatever stands on it; a new place rises behind a front that runs out from the trout while the old one goes flat.
import { BackSide, Color, Mesh, MeshLambertMaterial, PlaneGeometry, ShaderMaterial, SphereGeometry, Vector2, Vector4, type IUniform, type WebGLProgramParametersWithUniforms } from 'three';

/** Height of the ground. */
export const FLOOR = -2.3;
const RINGS = 5;

export const rubber = {
  /** x, z, seconds since it began, strength. */
  uRings: { value: Array.from({ length: RINGS }, () => new Vector4(0, 0, 99, 0)) },
};

const RING = /* glsl */ `
uniform vec4 uRings[${RINGS}];
/** Height of the ground here, and which way it leans. */
vec3 rings(vec2 p) {
  vec3 sum = vec3(0.0);
  for (int i = 0; i < ${RINGS}; i++) {
    vec4 r = uRings[i];
    if (r.w == 0.0) continue;
    vec2 d = p - r.xy;
    float far = length(d) + 0.001;
    float x = far - r.z * 11.0;
    float loud = r.w * exp(-r.z * 1.9 - x * x * 0.55) * smoothstep(0.0, 0.5, far);
    sum += loud * vec3(cos(x * 2.3), d / far * (-2.3 * sin(x * 2.3) - 1.1 * x * cos(x * 2.3)));
  }
  return sum;
}`;

/** Lets a material be shaken, and stand up or go flat with its place. */
export function matter<M extends MeshLambertMaterial>(material: M, stand: IUniform<Vector2>): M {
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, rubber, { uStand: stand });
    shader.vertexShader = shader.vertexShader.replace('#include <common>', `#include <common>\nuniform vec2 uStand;\n${RING}`).replace(
      '#include <begin_vertex>',
      `vec3 transformed = position;
      {
        vec3 w = (modelMatrix * vec4(position, 1.0)).xyz;
        float tall = w.y - ${FLOOR.toFixed(2)};
        vec3 shove = rings(w.xz);
        // x: how far the front has come. y: 1 what stands up behind it, -1 what goes flat.
        float k = clamp((uStand.x - length(w.xz)) / 9.0, 0.0, 1.0);
        float up = uStand.y > 0.0 ? 1.0 + 2.7 * pow(k - 1.0, 3.0) + 1.7 * pow(k - 1.0, 2.0) : 1.0 - k * k;
        transformed.y += tall * (up - 1.0) + shove.x;
        transformed.xz -= shove.yz * 0.1 * min(tall, 7.0);
      }`,
    );
  };
  material.customProgramCacheKey = () => 'matter';
  return material;
}
export const solid = (stand: IUniform<Vector2>) => matter(new MeshLambertMaterial({ vertexColors: true }), stand);
/** For what is simply there. */
export const standing: IUniform<Vector2> = { value: new Vector2(1e4, 1) };

export type Floor = { a: string; b: string; kind: number };
export type Sky = [top: string, bottom: string];

/** The ground and the sky, which change colour together behind the front. */
export class Backdrop {
  readonly ground: Mesh;
  readonly sky: Mesh;
  private readonly u = {
    uFront: { value: 1e4 },
    uTravel: { value: 0 },
    uNew: { value: [new Color(), new Color()] },
    uOld: { value: [new Color(), new Color()] },
    uKinds: { value: new Vector2() },
    uSkyNew: { value: [new Color(), new Color()] },
    uSkyOld: { value: [new Color(), new Color()] },
  };

  constructor() {
    const n = 110;
    const flat = new PlaneGeometry(2, 2, n, n).rotateX(-Math.PI / 2);
    // Fine under the trout, coarse far away.
    const at = flat.getAttribute('position');
    const spread = (v: number) => Math.sign(v) * (9 * Math.abs(v) + 81 * Math.abs(v) ** 5);
    for (let i = 0; i < at.count; i++) at.setXYZ(i, spread(at.getX(i)), 0, spread(at.getZ(i)));
    const material = new MeshLambertMaterial();
    material.onBeforeCompile = (shader: WebGLProgramParametersWithUniforms) => {
      Object.assign(shader.uniforms, rubber, this.u);
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', `#include <common>\nvarying vec3 vGround;\n${RING}`)
        .replace('#include <begin_vertex>', 'vGround = (modelMatrix * vec4(position, 1.0)).xyz;\nvec3 transformed = position + vec3(0.0, rings(vGround.xz).x, 0.0);');
      shader.fragmentShader = shader.fragmentShader
        .replace(
          '#include <common>',
          `#include <common>
          varying vec3 vGround;
          uniform float uFront, uTravel;
          uniform vec3 uNew[2], uOld[2];
          uniform vec2 uKinds;
          ${RING}
          float line(float x, float every, float wide) {
            float d = abs(fract(x / every + 0.5) - 0.5) * every;
            float soft = fwidth(x) * 0.75;
            return (1.0 - smoothstep(wide, wide + soft, d)) * min(1.0, wide * 2.0 / soft);
          }
          float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
          float pattern(float kind, vec2 p) {
            float blur = 1.0 - smoothstep(0.15, 0.6, max(fwidth(p.x), fwidth(p.y)));
            if (kind < 0.5) return max(line(p.y, 6.0, 0.045), line(p.x, 6.0, 0.045)); // slabs
            if (kind < 1.5) { // chequers
              vec2 s = sin(p * 1.5707963 / 1.5);
              return mix(0.5, smoothstep(-0.02, 0.02, s.x * s.y), blur);
            }
            if (kind < 2.5) return smoothstep(-0.05, 0.05, sin(p.y * 3.1415927 / 1.5 + 0.9 * sin(p.x * 1.1))) * 0.35 * blur; // raked sand
            if (kind < 3.5) { // terrazzo
              float chips = 0.0;
              for (int i = 0; i < 2; i++) {
                vec2 q = p * (i == 0 ? 1.0 : 1.7) + float(i) * 7.3, c = floor(q);
                float h = hash(c);
                vec2 d = fract(q) - 0.5 - 0.3 * (vec2(hash(c + 3.1), hash(c + 5.7)) - 0.5);
                float a = h * 6.28;
                d = mat2(cos(a), -sin(a), sin(a), cos(a)) * d;
                chips = max(chips, step(abs(d.x) + abs(d.y) * (1.0 + h), 0.12 + 0.2 * h));
              }
              return chips * blur;
            }
            if (kind < 4.5) return step(0.5, fract(p.y / 3.0)) * smoothstep(0.35, 0.3, abs(p.x)); // a line down the middle
            return line(length(p - vec2(0.0, floor(p.y / 12.0) * 12.0 + 6.0)), 1.5, 0.3) * blur; // ripples in a zen garden
          }`,
        )
        .replace(
          '#include <color_fragment>',
          `vec2 p = vec2(vGround.x, vGround.z - uTravel);
          vec3 shove = rings(vGround.xz);
          float front = uFront - length(vGround.xz);
          diffuseColor.rgb = front > 0.0 ? mix(uNew[0], uNew[1], pattern(uKinds.x, p)) : mix(uOld[0], uOld[1], pattern(uKinds.y, p));
          // The edge of the new colour is a bright line, and so is the crest of a ring.
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(1.0), smoothstep(0.35, 0.3, abs(front)) + clamp(abs(shove.z) * 0.5 - 0.1, 0.0, 0.5));`,
        )
        .replace('#include <normal_fragment_begin>', 'vec3 normal = normalize((viewMatrix * vec4(-shove.y, 1.0, -shove.z, 0.0)).xyz);\nvec3 nonPerturbedNormal = normal;');
    };
    this.ground = new Mesh(flat, material);
    this.ground.position.y = FLOOR;
    this.ground.receiveShadow = true;
    this.ground.frustumCulled = false;

    this.sky = new Mesh(
      new SphereGeometry(85, 24, 16),
      new ShaderMaterial({
        side: BackSide,
        depthWrite: false,
        uniforms: { uSkyNew: this.u.uSkyNew, uSkyOld: this.u.uSkyOld, uFront: this.u.uFront },
        vertexShader: 'varying vec3 d; void main() { d = position; gl_Position = projectionMatrix * viewMatrix * vec4(position + cameraPosition, 1.0); }',
        fragmentShader: `varying vec3 d; uniform vec3 uSkyNew[2], uSkyOld[2]; uniform float uFront;
          void main() {
            vec3 n = normalize(d);
            float h = smoothstep(-0.02, 0.5, n.y);
            // The new sky falls like a curtain once the front has reached the horizon.
            float here = smoothstep(0.0, 0.004, n.y - 1.1 + max(0.0, uFront - 20.0) * 0.04);
            vec3 c = mix(mix(uSkyOld[1], uSkyOld[0], h), mix(uSkyNew[1], uSkyNew[0], h), here);
            gl_FragColor = vec4(c, 1.0);
            #include <colorspace_fragment>
          }`,
      }),
    );
    this.sky.renderOrder = -10;
    this.sky.frustumCulled = false;
  }

  paint(floor: Floor, sky: Sky) {
    const { u } = this;
    for (const [now, was] of [[u.uNew, u.uOld], [u.uSkyNew, u.uSkyOld]] as const) now.value.forEach((c, i) => was.value[i]!.copy(c));
    u.uKinds.value.y = u.uKinds.value.x;
    u.uKinds.value.x = floor.kind;
    u.uNew.value[0]!.set(floor.a);
    u.uNew.value[1]!.set(floor.b);
    u.uSkyNew.value[0]!.set(sky[0]);
    u.uSkyNew.value[1]!.set(sky[1]);
  }
  set front(x: number) {
    this.u.uFront.value = x;
  }
  set travel(x: number) {
    this.u.uTravel.value = x % 240;
  }
  /** The colour at the horizon, for the haze. */
  haze(into: Color, k: number) {
    return into.copy(this.u.uSkyOld.value[1]!).lerp(this.u.uSkyNew.value[1]!, k);
  }
}

let next = 0;
export function ring(x: number, z: number, power: number) {
  rubber.uRings.value[next]!.set(x, z, 0, power);
  next = (next + 1) % RINGS;
}
export function rings(dt: number) {
  for (const r of rubber.uRings.value) if (r.w && (r.z += dt) > 3) r.w = 0;
}
