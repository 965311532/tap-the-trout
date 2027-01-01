import { Vector4, type WebGLProgramParametersWithUniforms } from 'three';

// Both the first, light material and the later skins share these markings, even in the mirror.
export class Marks {
  private readonly spots = new Vector4(0, 0, 0, 0);

  set(number: number) {
    // Fold in both ends of a twelve-digit number before mixing the four pattern parameters.
    let seed = number ^ Math.imul(Math.floor(number / 2 ** 32), 0x9e3779b1);
    const next = () => {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      return seed / 2 ** 32;
    };
    next();
    this.spots.set(next(), next(), next(), next());
  }

  paint(shader: WebGLProgramParametersWithUniforms, dressed: boolean) {
    shader.uniforms.uSpots = { value: this.spots };
    shader.vertexShader = 'varying vec2 vFlank;\n' + shader.vertexShader.replace('#include <project_vertex>', 'vFlank = position.xy;\n#include <project_vertex>');
    shader.fragmentShader = 'varying vec2 vFlank; uniform vec4 uSpots;\n' + shader.fragmentShader.replace(
      '#include <lights_physical_fragment>',
      `if (${dressed ? 'uSkin >= 0' : 'true'} && vFlank.x > -1.65 && vFlank.x < 2.25) {
        // A scattering of dark spots with pale rims.
        vec2 st = vFlank * vec2(3.9, 5.2) + uSpots.xy;
        vec2 cell = floor(st);
        float seed = fract(dot(cell, vec2(0.315, 0.617) + uSpots.zw));
        vec2 offset = fract(st) - 0.5 + 0.44 * (vec2(seed, fract(seed * 7.3)) - 0.5);
        float dotSize = length(offset) - 0.19 * seed;
        float back = smoothstep(0.04, 0.26, vFlank.y) * smoothstep(0.25, 0.5, seed);
        diffuseColor.rgb = mix(diffuseColor.rgb, mix(vec3(0.012, 0.007, 0.01), vec3(0.92, 0.79, 0.62), smoothstep(-0.02, 0.05, dotSize)), back * (1.0 - smoothstep(0.05, 0.15, dotSize)) * 0.84);
      }
      #include <lights_physical_fragment>`,
    );
  }
}
