// Pick a single pixel of the last pose. The same vertices and fin cutouts as the visible trout,
// without lights, paint, reflections or a readback that blocks the next frame.
import { Mesh, PerspectiveCamera, Scene, ShaderMaterial, WebGLRenderTarget, type BufferGeometry, type Group, type MeshStandardMaterial, type WebGLRenderer } from 'three';
import { profile } from './mesh';
import { poseShader, type Rig } from './rig';
import { SNOUT, TAIL } from './shape';

export function picker(trout: Group, rig: Rig) {
  const scene = new Scene();
  const camera = new PerspectiveCamera();
  const target = new WebGLRenderTarget(1, 1);
  const surface = { value: 0 };
  for (const [i, part] of (['body', 'eye', 'fin'] as const).entries()) {
    const original = trout.children[i] as Mesh<BufferGeometry, MeshStandardMaterial>;
    const material = new ShaderMaterial({
      uniforms: { ...rig, surface, fins: { value: original.material.map }, cutoff: { value: original.material.alphaTest } },
      side: original.material.side,
      vertexShader: `${poseShader(part)}
        varying vec2 paint, rest;
        varying float height;
        void main() {
          vec3 p = position, n = normal;
          pose(p, n);
          paint = uv;
          rest = vec2((position.x - restX(0.0)) / (restX(1.0) - restX(0.0)), position.y);
          height = (modelMatrix * vec4(p, 1.0)).y;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
        }`,
      fragmentShader: `
        uniform sampler2D fins;
        uniform float surface, cutoff;
        varying vec2 paint, rest;
        varying float height;
        void main() {
          if (height < surface) discard;
          ${part === 'fin' ? 'if (texture2D(fins, paint).a < cutoff) discard;' : ''}
          gl_FragColor = vec4(rest.x / 1.2, 0.5 + rest.y / 3.0, 1.0, 1.0);
        }`,
    });
    const copy = new Mesh(original.geometry, material);
    copy.frustumCulled = false;
    scene.add(copy);
  }

  return {
    prepare: (renderer: WebGLRenderer) => renderer.compileAsync(scene, camera),
    async find(renderer: WebGLRenderer, view: PerspectiveCamera, x: number, y: number, water: number) {
      const { fullWidth: w, fullHeight: h, offsetY } = view.view!;
      if (x < 0 || y < 0 || x >= w || y >= h) return null;
      const pixel = 1 / renderer.getPixelRatio();
      camera.copy(view);
      camera.setViewOffset(w, h, x - pixel / 2, y + offsetY - pixel / 2, pixel, pixel);
      scene.position.copy(trout.position);
      scene.quaternion.copy(trout.quaternion);
      scene.scale.copy(trout.scale);
      surface.value = water;
      const previous = renderer.getRenderTarget();
      renderer.setRenderTarget(target);
      try {
        renderer.render(scene, camera);
      } finally {
        renderer.setRenderTarget(previous);
      }
      const data = new Uint8Array(4);
      await renderer.readRenderTargetPixelsAsync(target, 0, 0, 1, 1, data);
      if (!data[2]) return null;
      const s = data[0]! * 1.2 / 255;
      const dy = (data[1]! / 255 - 0.5) * 3;
      const { up, down } = profile(SNOUT + Math.min(1, s) * (TAIL - SNOUT));
      return { s, h: Math.max(-1, Math.min(1, dy / (dy > 0 ? up : down))) };
    },
  };
}
