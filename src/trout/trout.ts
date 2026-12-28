// The trout you see: three skins (body, fins, eyes) over one rig.
import { BackSide, Color, DoubleSide, Group, Mesh, MeshBasicMaterial, MeshPhysicalMaterial, MeshStandardMaterial, PlaneGeometry, PMREMGenerator, Scene, ShaderMaterial, SphereGeometry, SRGBColorSpace, Texture, TextureLoader, type WebGLRenderer } from 'three';
import { bodyGeometry, eyeGeometry, finGeometry } from './mesh';
import { createRig, follow, type Rig } from './rig';

const texture = async (name: string, colour: boolean) => {
  const t = await new TextureLoader().loadAsync(`/${name}.webp`);
  t.flipY = false;
  t.anisotropy = 4;
  if (colour) t.colorSpace = SRGBColorSpace;
  return t;
};
export const loadSkin = async () => {
  const [skin, relief, fins] = await Promise.all([texture('skin', true), texture('relief', false), texture('fins', true)]);
  return { skin, relief, fins };
};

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

export type Skin = Awaited<ReturnType<typeof loadSkin>>;

export function createTrout(textures: Skin): { group: Group; rig: Rig } {
  const rig = createRig();
  const group = new Group();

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
    // Light shines through the skin between the rays.
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <emissivemap_fragment>',
      `#include <emissivemap_fragment>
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

  for (const mesh of [new Mesh(bodyGeometry(), body), new Mesh(eyeGeometry(), eyes), new Mesh(finGeometry(), fins)]) {
    mesh.frustumCulled = false;
    group.add(mesh);
  }
  return { group, rig };
}
