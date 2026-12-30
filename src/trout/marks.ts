import { Color, Vector4, type WebGLProgramParametersWithUniforms } from 'three';
import { gift } from '../lake';

// Both the first, light material and the later skins share these markings, even in the mirror.
export class Marks {
  private readonly spots = new Vector4(0, 0, 0, 0);
  private readonly jewel = new Vector4(0, 0, 0, -1);

  set(number: number, worn: number) {
    // Fold in both ends of a twelve-digit number before mixing the four pattern parameters.
    let seed = number ^ Math.imul(Math.floor(number / 2 ** 32), 0x9e3779b1);
    const next = () => {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      return seed / 2 ** 32;
    };
    next();
    this.spots.set(next(), next(), next(), next());
    if (worn < 0) this.jewel.w = -1;
    else {
      const { colour, shape } = gift(worn);
      const { r, g, b } = new Color(colour);
      this.jewel.set(r, g, b, shape);
    }
  }

  paint(shader: WebGLProgramParametersWithUniforms, dressed: boolean) {
    shader.uniforms.uSpots = { value: this.spots };
    shader.uniforms.uJewel = { value: this.jewel };
    shader.vertexShader = 'varying vec2 vFlank;\n' + shader.vertexShader.replace('#include <project_vertex>', 'vFlank = position.xy;\n#include <project_vertex>');
    shader.fragmentShader = 'varying vec2 vFlank; uniform vec4 uSpots, uJewel;\n' + shader.fragmentShader.replace(
      '#include <lights_physical_fragment>',
      `if (${dressed ? 'uSkin >= 0' : 'true'} && vFlank.x > -1.65 && vFlank.x < 2.25) {
        // A scattering of dark spots with pale rims above a little constellation of jewels.
        vec2 st = vFlank * vec2(3.9, 5.2) + uSpots.xy;
        vec2 cell = floor(st);
        float seed = fract(dot(cell, vec2(0.315, 0.617) + uSpots.zw));
        vec2 offset = fract(st) - 0.5 + 0.44 * (vec2(seed, fract(seed * 7.3)) - 0.5);
        float dotSize = length(offset) - 0.19 * seed;
        float back = smoothstep(0.04, 0.26, vFlank.y) * smoothstep(0.25, 0.5, seed);
        diffuseColor.rgb = mix(diffuseColor.rgb, mix(vec3(0.012, 0.007, 0.01), vec3(0.92, 0.79, 0.62), smoothstep(-0.02, 0.05, dotSize)), back * (1.0 - smoothstep(0.05, 0.15, dotSize)) * 0.84);
        if (uJewel.w >= 0.0) {
          float x = (vFlank.x + 1.65) * 1.8;
          float order = floor(x);
          float drift = fract(order * (0.32 + uSpots.x * 0.46) + uSpots.y);
          vec2 pos = vec2((fract(x) - 0.5) * 0.56, vFlank.y - 0.42 * (drift - 0.5));
          vec2 a = abs(pos) / (0.078 + 0.046 * fract(order * 0.62 + uSpots.z));
          float d = length(a);
          if (uJewel.w == 1.0) d = (a.x + a.y + 2.4 * a.x * a.y) * 0.56;
          if (uJewel.w == 2.0) d = abs(d - 0.84) * 2.8;
          if (uJewel.w == 3.0) d = a.x + 0.72 * a.y;
          float edge = 1.0 - smoothstep(0.96, 1.32, d);
          float gem = 1.0 - smoothstep(0.68, 0.96, d);
          vec3 shine = mix(uJewel.rgb, vec3(1.0), 1.0 - smoothstep(0.05, 0.55, length((pos - vec2(-0.02, 0.02)) * 10.0)));
          diffuseColor.rgb = mix(diffuseColor.rgb, mix(vec3(0.022, 0.012, 0.028), shine, gem), edge);
          totalEmissiveRadiance = mix(totalEmissiveRadiance, shine * gem * 0.66, edge);
        }
      }
      #include <lights_physical_fragment>`,
    );
  }
}
