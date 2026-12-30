// How each skin looks (what it is called and takes: ../skins.ts). Painted on the graphics card over the trout's own spots and
// scales, so a skin is a few lines and no picture. The page fetches this file once the trout is there.
// Numbers are the places in SKINS.
import { Data3DTexture, LinearFilter, RedFormat, RepeatWrapping } from 'three';

// Sample the same little volume of noise across the body and fins. The GPU blends its
// eight nearest points instead of recalculating all eight at each scale of the pattern.
const size = 32;
const field = new Uint8Array(size ** 3);
let seed = 193;
for (let i = 0; i < field.length; i++) {
  seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
  field[i] = seed >>> 24;
}
export const noise = new Data3DTexture(field, size, size, size);
noise.format = RedFormat;
noise.wrapS = noise.wrapT = noise.wrapR = RepeatWrapping;
noise.minFilter = noise.magFilter = LinearFilter;
noise.needsUpdate = true;

export const DRESS = /* glsl */ `
uniform int uSkin;
uniform int uBefore;
uniform float uSweep;
uniform float uHeat;
uniform float uClock;
varying vec3 vRest;

float hash31(vec3 p) { p = fract(p * vec3(0.1031, 0.1030, 0.0973)); p += dot(p, p.yxz + 33.33); return fract((p.x + p.y) * p.z); }
uniform highp sampler3D uNoise;
float cloud(vec3 x) {
  vec3 f = fract(x);
  return texture(uNoise, (floor(x) + f * f * (3.0 - 2.0 * f) + 0.5) / ${size}.0).r;
}
float clouds(vec3 p) { return cloud(p) * 0.55 + cloud(p * 2.1 + 9.0) * 0.3 + cloud(p * 4.3 + 21.0) * 0.15; }
/** Distance to the nearest crack between cells. */
float crack(vec3 p) {
  vec3 i = floor(p), f = fract(p);
  float a = 9.0, b = 9.0;
  for (int x = -1; x <= 1; x++) for (int y = -1; y <= 1; y++) for (int z = -1; z <= 1; z++) {
    vec3 g = vec3(x, y, z);
    vec3 o = g + vec3(hash31(i + g), hash31(i + g + 17.0), hash31(i + g + 41.0)) - f;
    float d = dot(o, o);
    if (d < a) { b = a; a = d; } else if (d < b) b = d;
  }
  return sqrt(b) - sqrt(a);
}

/** p: place on the resting body, x from snout to tail, y up. spot: on a dark spot. grain: scales, about 1. */
void wear(int skin, vec3 p, float spot, float grain, inout vec3 c, inout float rough, inout float metal, inout vec3 glow) {
  if (skin == 0) return;
  float back = smoothstep(-0.35, 0.6, p.y);
  vec3 q = vec3(p.x, p.y, p.z * 0.6);
  if (skin < 0) { // not earned yet: its shadow
    c = vec3(0.0); rough = 1.0; glow = vec3(0.055, 0.15, 0.17);
  } else if (skin == 1) { // Briar
    c = mix(vec3(0.95, 0.62, 0.66), vec3(0.62, 0.035, 0.13), back);
    float mark = smoothstep(0.35, 0.8, sin(p.x * 5.4 + 0.6)) * exp(-pow((p.y - 0.03) / 0.3, 2.0));
    c = mix(c, vec3(0.36, 0.008, 0.075), mark * 0.6) * grain;
    c = mix(c, vec3(0.09, 0.0, 0.02), spot * 0.85);
  } else if (skin == 2) { // Lantern
    float n = clouds(q * vec3(0.95, 1.5, 1.5) + 7.3) + 0.1 * (back - 0.4);
    c = mix(vec3(0.93, 0.88, 0.82), vec3(0.93, 0.13, 0.012), smoothstep(0.5, 0.525, n));
    c = mix(c, vec3(0.012, 0.012, 0.018), smoothstep(0.61, 0.63, clouds(q * vec3(1.3, 2.0, 2.0) + 31.7) + 0.07 * back));
    c *= mix(1.0, grain, 0.7);
    glow = vec3(1.,.32,.04)*smoothstep(.2,.3,c.r-c.g)*(.12+uHeat*.75);
  } else if (skin == 3) { // Warden
    c = mix(vec3(0.95, 0.78, 0.5), vec3(0.93, 0.27, 0.012), smoothstep(-0.5, 0.0, p.y)) * grain;
    float w = sin(p.x * 8.5 + 3.4 * cloud(q * 2.0) + p.y * 1.4);
    float thick = 0.62 - 0.5 * back + 0.35 * smoothstep(-0.25, -0.7, p.y);
    c = mix(c, vec3(0.012, 0.008, 0.006), smoothstep(thick, thick + 0.14, w));
  } else if (skin == 4) { // Wisp
    float wave = pow(0.5 + 0.5 * sin(p.x * 2.1 - uClock * 2.6), 4.0);
    c = mix(vec3(0.012, 0.035, 0.07), vec3(0.003, 0.007, 0.02), back) * grain;
    glow = vec3(0.02, 0.75, 0.95) * spot * (0.45 + 1.5 * wave + 1.6 * uHeat) + vec3(0.0, 0.1, 0.2) * exp(-pow((p.y + 0.02) / 0.05, 2.0)) * (0.5 + wave);
    vec2 dots = vec2(p.x*4.,(p.y-.15*sin(p.x*1.7))*6.);
    float bead = length(fract(dots)-.5);
    float row = exp(-abs(floor(dots.y))*.95);
    glow += vec3(.08,.88,1.)*row*(1.2+1.6*wave+uHeat)*(1.-smoothstep(.05,.2,bead));
    rough = 0.35;
  } else if (skin == 5) { // Mail
    c = vec3(0.83, 0.87, 0.9) * (1.0 - 0.55 * spot); metal = 1.0; rough = 0.09 + 0.12 * abs(grain - 1.0);
  } else if (skin == 6) { // Cinder
    float edge = crack(q * vec3(2.3, 3.0, 3.0) + 0.25 * cloud(q * 5.0));
    float hot = 1.0 - smoothstep(0.0, 0.17, edge);
    float beat = 0.7 + 0.3 * sin(uClock * 1.7 + p.x * 1.5) + 1.3 * uHeat;
    c = vec3(0.03, 0.022, 0.02) * grain; rough = 0.7;
    glow = (mix(vec3(0.75, 0.03, 0.0), vec3(1.0, 0.5, 0.06), hot * hot) * hot + vec3(0.16, 0.012, 0.0) * (1.0 - smoothstep(0.0, 0.5, edge))) * beat * 1.5;
  } else if (skin == 7) { // Astral
    float a = clouds(q * 1.5 + vec3(uClock * 0.05, 0.0, 0.0)), b = clouds(q * 2.2 + 13.0 - vec3(uClock * 0.03));
    c = vec3(0.012, 0.006, 0.035);
    glow = mix(vec3(0.34, 0.015, 0.5), vec3(0.0, 0.2, 0.62), smoothstep(0.35, 0.65, b)) * pow(smoothstep(0.3, 0.75, a), 1.6) * (0.9 + 0.8 * uHeat);
    for (int k = 0; k < 2; k++) {
      vec3 s = q * (k == 0 ? 11.0 : 19.0), i = floor(s);
      float h = hash31(i + float(k) * 7.0);
      float d = length(fract(s) - 0.5 - 0.25 * (vec3(h, fract(h * 7.0), fract(h * 13.0)) - 0.5));
      glow += vec3(1.0, 0.94, 0.86) * step(0.8, h) * smoothstep(0.3, 0.04, d) * (0.6 + 0.8 * sin(uClock * (1.0 + h * 3.0) + h * 90.0)) * 1.3;
    }
    glow = max(glow, 0.0); rough = 0.3;
  } else if (skin == 8) { // Crown
    c = vec3(1.0, 0.56, 0.1) * (0.8 + 0.2 * grain) * (1.0 - 0.5 * spot); metal = 1.0; rough = 0.2 + 0.1 * abs(grain - 1.0);
    vec3 s = q * 14.0;
    float h = hash31(floor(s));
    glow = vec3(1.0, 0.85, 0.5) * step(0.9, h) * smoothstep(0.35, 0.0, length(fract(s) - 0.5)) * pow(max(0.0, sin(uClock * 1.6 + h * 200.0)), 12.0) * 2.0;
  } else if (skin == 9) { // Monarch
    vec3 band = 0.5 + 0.5 * cos(6.2832 * (p.x * 0.17 - p.y * 0.22 - uClock * 0.13 + vec3(0.0, 0.33, 0.67)));
    c = pow(band, vec3(1.4)) * grain;
    c = mix(c, vec3(1.0), spot * 0.9);
    glow = pow(band, vec3(1.8)) * (0.12 + 0.35 * uHeat);
  } else if (skin == 10) { // Orbit: luminous rings round a dark planet
    float orbit = abs(sin(4.0 * p.x + 2.5 * p.y + 0.55 * sin(p.x * 2.0 + uClock)));
    float ring = 1.0 - smoothstep(0.04, 0.22, orbit);
    c = mix(vec3(0.04, 0.09, 0.16), vec3(0.003, 0.006, 0.03), back) * grain;
    glow = vec3(0.18, 0.83, 1.0) * (ring + 0.14 * spot) * (1.0 + uHeat);
    metal = 0.55;
  } else if (skin == 11) { // Tide: lines of foam on green glass
    float wave = p.y * 6.0 + 1.3 * sin(p.x * 2.5 - uClock) + clouds(q * 3.0) * 2.5;
    float foam = smoothstep(0.82, 1.0, sin(wave));
    c = mix(vec3(0.01, 0.92, 0.58), vec3(0.0, 0.045, 0.11), back) * grain;
    glow = vec3(0.52, 1.0, 0.88) * foam * (0.7 + uHeat);
    rough = 0.14;
  } else if (skin == 12) { // Bloom: whorls of coral petals
    float petal = clouds(q * 2.4 + 0.12 * uHeat);
    c = mix(vec3(0.2, 0.003, 0.06), vec3(1.0, 0.24, 0.42), smoothstep(0.34, 0.53, petal));
    c = mix(c, vec3(1.0, 0.83, 0.62), smoothstep(0.56, 0.61, petal)) * grain;
    glow = vec3(1.0, 0.1, 0.25) * smoothstep(0.76, 1.0, cos(petal * 45.0)) * (0.26 + 0.7 * uHeat);
  } else if (skin == 13) { // Comet: long trails of light blowing back from the nose
    float trail = cloud(q * vec3(1.2, 17.0, 4.0) - vec3(uClock * 1.8, 0.0, 0.0));
    c = mix(vec3(0.07, 0.01, 0.21), vec3(0.38, 0.08, 0.86), trail) * grain;
    glow = mix(vec3(0.35, 0.62, 1.0), vec3(1.0, 0.6, 0.9), back) * (smoothstep(0.6, 0.84, trail) + 1.0 - smoothstep(-3.2, -1.7, p.x)) * (1.6 + uHeat);
  } else { // Sun: a white-hot heart under plates of gold
    float fire = clouds(q * 3.0 + vec3(0.0, -uClock * 0.6, 0.0));
    c = mix(vec3(0.92, 0.12, 0.005), vec3(1.0, 0.64, 0.08), fire) * grain;
    glow = vec3(1.0, 0.52, 0.08) * (0.2 + smoothstep(0.45, 0.68, fire) * (1.25 + uHeat));
    glow += vec3(1.0, 0.9, 0.52) * spot;
    metal = 0.82;
    rough = 0.18;
  }
}
/** The new skin runs from the snout to the tail behind a bright edge. */
void dress(float spot, float grain, float bare, inout vec3 c, inout float rough, inout float metal, inout vec3 glow) {
  float edge = uSweep - (vRest.x + 3.2) / 6.6 + 0.05 * sin(vRest.y * 9.0 + uClock * 14.0);
  vec3 was = c;
  vec4 were = vec4(glow, rough);
  float plain = metal;
  wear(edge > 0.0 ? uSkin : uBefore, vRest, spot, grain, c, rough, metal, glow);
  glow += vec3(1.0, 0.97, 0.88) * exp(-pow(edge / 0.03, 2.0)) * 2.5 * step(uSweep, 1.2);
  c = mix(c, was, bare); glow = mix(glow, were.rgb, bare); rough = mix(rough, were.a, bare); metal = mix(metal, plain, bare);
}
`;
