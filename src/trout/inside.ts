// Somebody is in there, with a candle: a warm light through her flank and, in front of it, a small shadow with a crown.
import type { WebGLProgramParametersWithUniforms } from 'three';

export class Inside {
  /** How bright, seconds, how much of a fire, and how far he has got towards the mouth. */
  readonly uniform = { value: { x: 0, y: 0, z: 0, w: 0 } };
  paint(shader: WebGLProgramParametersWithUniforms) {
    shader.uniforms.uInside = this.uniform;
    shader.vertexShader = 'varying vec2 vBelly;\n' + shader.vertexShader.replace('#include <project_vertex>', 'vBelly = position.xy;\n#include <project_vertex>');
    shader.fragmentShader = 'varying vec2 vBelly; uniform vec4 uInside;\n' + shader.fragmentShader.replace(
      '#include <opaque_fragment>',
      `if (uInside.x > 0.0) {
        float t = uInside.y;
        float flicker = 0.88 + 0.08 * sin(t * 11.0) + 0.06 * sin(t * 17.0 + 2.0 * sin(t * 3.0));
        vec2 p = vBelly - vec2(-0.55 - 2.0 * uInside.w, -0.1 + 0.02 * sin(t * 1.3));
        float glow = exp(-dot(p * vec2(0.62, 1.05), p * vec2(0.62, 1.05)) * (2.3 - 0.9 * uInside.z));
        // Sitting down, holding up his fork.
        vec2 k = (p - vec2(0.06 * sin(t * 0.7), 0.0)) / 0.36;
        float robe = max(abs(k.x) - 0.62 + 0.42 * (k.y + 1.0), max(k.y - 0.25, -1.1 - k.y));
        float head = length(k - vec2(0.0, 0.5)) - 0.33;
        float crown = max(max(abs(k.x) - 0.33, 0.72 - k.y), k.y - 0.98 - 0.24 * abs(fract(k.x * 2.3 + 0.5) * 2.0 - 1.0));
        float side = abs(k.x - 0.74);
        float fork = min(max(side - 0.045, abs(k.y - 0.1) - 0.6), max(side - 0.17, abs(k.y - 0.72) - 0.05));
        float tines = max(min(side, abs(side - 0.13)) - 0.035, abs(k.y - 0.92) - 0.2);
        float him = min(min(robe, head), min(crown, min(fork, tines)));
        float shadow = 1.0 - smoothstep(-0.05, 0.09, him);
        outgoingLight = mix(outgoingLight, outgoingLight * 0.35, glow * uInside.x * 0.8);
        outgoingLight += uInside.x * flicker * glow * mix(vec3(1.5, 0.62, 0.13), vec3(1.9, 0.5, 0.06), uInside.z) * (1.0 - 0.94 * shadow);
      }
      #include <opaque_fragment>`,
    );
  }
}
