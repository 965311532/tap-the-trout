// The trout you see: three skins (body, fins, eyes) over one rig.
import { BackSide, Color, DoubleSide, Group, Mesh, MeshBasicMaterial, MeshDepthMaterial, MeshPhysicalMaterial, MeshStandardMaterial, PlaneGeometry, PMREMGenerator, Scene, ShaderMaterial, SphereGeometry, SRGBColorSpace, Texture, type Material, type WebGLRenderer } from 'three';
import type { Marks } from './marks';
import { bodyGeometry, eyeGeometry, finGeometry } from './mesh';
import { createRig, follow, shade, type Rig } from './rig';

/** The painted surfaces: colours, relief, fins. */
export type Paint = { skin: HTMLImageElement; relief: HTMLImageElement; fins: HTMLImageElement };
const texture = (image: HTMLImageElement, colour: boolean) => {
  const t = new Texture(image);
  t.flipY = false;
  t.anisotropy = 4;
  if (colour) t.colorSpace = SRGBColorSpace;
  t.needsUpdate = true;
  return t;
};

/** What dress.ts needs to know: the skin worn, the one before, how far the change has come, and how excited the trout is. */
export const createWorn = () => ({ uSkin: { value: 0 }, uBefore: { value: 0 }, uSweep: { value: 2 }, uHeat: { value: 0 }, uClock: { value: 0 } });
export type Worn = ReturnType<typeof createWorn>;

/** A studio of soft lights over a pool: what the wet skin mirrors. */
export function studio(renderer: WebGLRenderer): Texture {
  const scene = new Scene();
  const room = new Mesh(
    new SphereGeometry(20, 32, 24),
    new ShaderMaterial({
      side: BackSide,
      vertexShader: 'varying vec3 d; void main() { d = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: `varying vec3 d; void main() {
        float h = normalize(d).y;
        vec3 c = mix(vec3(0.42, 0.55, 0.56), vec3(0.72, 0.8, 0.8), smoothstep(-0.05, 0.55, h));
        c = mix(c, vec3(0.1, 0.25, 0.28), smoothstep(0.0, -0.5, h));
        gl_FragColor = vec4(c, 1.0); }`,
    }),
  );
  scene.add(room);
  const lamp = (w: number, h: number, power: number, tint: string, x: number, y: number, z: number) => {
    const m = new Mesh(new PlaneGeometry(w, h), new MeshBasicMaterial({ color: new Color(tint).multiplyScalar(power), side: DoubleSide }));
    m.position.set(x, y, z);
    m.lookAt(0, 0, 0);
    scene.add(m);
  };
  lamp(13, 3.2, 9, '#ffffff', -2, 11, 5);
  lamp(3, 9, 3.2, '#fff1dc', -13, 3, 6);
  lamp(16, 1.2, 4, '#e2fbff', 2, 4.5, -13);
  lamp(4, 5, 2, '#ffe3d2', 13, 2, 7);
  const pmrem = new PMREMGenerator(renderer);
  const out = pmrem.fromScene(scene, 0.012).texture;
  pmrem.dispose();
  scene.traverse((o) => {
    if (o instanceof Mesh) {
      o.geometry.dispose();
      o.material.dispose();
    }
  });
  return out;
}

type Program = Parameters<Material['onBeforeCompile']>[0];
/** Paints a skin over the colours. `bare`: where the flesh shows instead. */
function wear(shader: Program, worn: Worn, dress: string, bare: string) {
  Object.assign(shader.uniforms, worn);
  shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vRest;').replace('#include <project_vertex>', 'vRest = position;\n#include <project_vertex>');
  shader.fragmentShader = shader.fragmentShader.replace('#include <common>', `#include <common>\n${dress}`).replace(
    '#include <emissivemap_fragment>',
    `#include <emissivemap_fragment>
    float tone = dot(diffuseColor.rgb, vec3(0.3, 0.5, 0.2));
    float around = dot(texture2D(map, vMapUv, 4.0).rgb, vec3(0.3, 0.5, 0.2));
    dress(1.0 - smoothstep(0.022, 0.06, tone), clamp(tone / max(around, 0.03), 0.55, 1.35), ${bare}, diffuseColor.rgb, roughnessFactor, metalnessFactor, totalEmissiveRadiance);`,
  );
}

/** `room`: what her wet skin mirrors. Nothing else in the scene shines. */
export function createTrout(paint: Paint, room: Texture, marks?: Marks) {
  const rig = createRig();
  const group = new Group();
  const maps = { skin: texture(paint.skin, true), relief: texture(paint.relief, false), fins: texture(paint.fins, true) };
  const { body, fins, eyes } = materials(maps, rig, room, marks);
  for (const [part, mesh] of Object.entries({ body: new Mesh(bodyGeometry(), body), eye: new Mesh(eyeGeometry(), eyes), fin: new Mesh(finGeometry(), fins) }) as ['body' | 'eye' | 'fin', Mesh][]) {
    mesh.frustumCulled = false;
    mesh.castShadow = part !== 'eye';
    const shadow = new MeshDepthMaterial(part === 'fin' ? { map: maps.fins, alphaTest: 0.35, side: DoubleSide } : {});
    shadow.onBeforeCompile = (shader) => shade(shader, rig, part);
    shadow.customProgramCacheKey = () => `shadow ${part}`;
    mesh.customDepthMaterial = shadow;
    group.add(mesh);
  }
  /** The same trout able to wear skins: a second pair of materials, for whoever has one. */
  const dressed = (worn: Worn, dress: string) => {
    const more = materials(maps, rig, room, marks, { worn, dress });
    const copy = new Group();
    const all = group.children as Mesh[];
    [more.body, null, more.fins].forEach((material, i) => material && copy.add(Object.assign(new Mesh(all[i]!.geometry, material), { frustumCulled: false })));
    const put = () => [more.body, null, more.fins].forEach((material, i) => material && (all[i]!.material = material));
    return { copy, put };
  };
  return { group, rig, dressed };
}

type Maps = Record<keyof Paint, Texture>;
function materials(textures: Maps, rig: Rig, room: Texture, marks?: Marks, skins?: { worn: Worn; dress: string }) {
  const body = new MeshPhysicalMaterial({
    map: textures.skin,
    bumpMap: textures.relief,
    bumpScale: 1.4,
    vertexColors: true,
    roughness: 0.42,
    clearcoat: 1,
    clearcoatRoughness: 0.16,
    envMapIntensity: 0.9,
  });
  body.onBeforeCompile = (shader) => {
    follow(shader, rig, 'body');
    if (skins) wear(shader, skins.worn, skins.dress, 'smoothstep(0.7, 0.4, vColor.g)');
    marks?.paint(shader, !!skins);
    // Mother of pearl: the pale flank turns from rose to green as it leans away.
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <lights_physical_fragment>',
      `float lean = 1.0 - saturate(dot(normal, normalize(vViewPosition)));
      float pale = smoothstep(0.35, 0.8, dot(diffuseColor.rgb, vec3(0.33)));
      vec3 pearl = 0.5 + 0.5 * cos(6.2832 * (vec3(0.0, 0.33, 0.62) + lean * 0.95 + 0.05));
      diffuseColor.rgb *= mix(vec3(1.0), 0.72 + 0.56 * pearl, pale * smoothstep(0.1, 0.75, lean) * 0.55);
      #include <lights_physical_fragment>
      // The flesh inside mouth and gills does not shine.
      float inside = smoothstep(0.7, 0.4, vColor.g);
      material.clearcoat *= 1.0 - inside;
      material.specularColor *= 1.0 - 0.85 * inside;`,
    );
  };

  const fins = new MeshStandardMaterial({ map: textures.fins, side: DoubleSide, transparent: true, alphaTest: 0.35, roughness: 0.38, envMapIntensity: 0.9 });
  fins.onBeforeCompile = (shader) => {
    follow(shader, rig, 'fin');
    if (skins) wear(shader, skins.worn, skins.dress, '0.0');
    // Light shines through the skin between the rays.
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <lights_physical_fragment>',
      `#include <lights_physical_fragment>
      totalEmissiveRadiance += diffuseColor.rgb * diffuseColor.rgb * (1.15 - diffuseColor.a) * 0.9;`,
    );
  };

  const eyes = new MeshPhysicalMaterial({ roughness: 0.32, clearcoat: 1, clearcoatRoughness: 0.03, envMapIntensity: 1.1, vertexColors: true });
  eyes.defines = { ...eyes.defines, USE_UV: '' };
  eyes.onBeforeCompile = (shader) => {
    follow(shader, rig, 'eye');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform vec4 uGaze;')
      .replace(
        '#include <color_fragment>',
        `vec2 e = vUv - uGaze.xy * 0.2;
        float r = length(e);
        float a = atan(e.y, e.x);
        // The pupil of a trout comes to a soft point towards the snout.
        float pupil = uGaze.z * (1.0 + 0.2 * pow(max(0.0, -e.x / max(r, 0.001)), 5.0));
        float fleck = sin(a * 9.0 + 2.0 * sin(a * 4.0)) * 0.5 + 0.5;
        vec3 iris = mix(vec3(0.62, 0.36, 0.07), vec3(0.93, 0.7, 0.28), fleck * 0.6 + 0.4 * smoothstep(pupil, 0.9, r));
        iris = mix(iris, vec3(0.2, 0.12, 0.04), smoothstep(0.74, 0.97, length(vUv)));
        iris = mix(iris, vec3(0.98, 0.82, 0.45), 0.7 * exp(-pow((r - pupil - 0.05) / 0.04, 2.0)));
        diffuseColor.rgb = mix(vec3(0.004, 0.006, 0.01), iris, smoothstep(pupil - 0.02, pupil + 0.025, r));`,
      );
  };

  if (skins) for (const [part, material] of Object.entries({ body, fins })) material.customProgramCacheKey = () => `dressed ${part}`;
  for (const material of [body, fins, eyes]) material.envMap = room;
  return { body, fins, eyes };
}
