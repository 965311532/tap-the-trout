// The far shore and the sky above it. Drawn twice by the pool's existing mirror, so a tap breaks up
// even the lights in the windows. The textures and this shader travel together, just before dusk.
import { Color, RepeatWrapping, ShaderMaterial, TextureLoader, type DirectionalLight } from 'three';
import { AIR, type createSky, type Pool } from './pool';
import shore from './shore.webp';
import mist from './mist.webp';
import './night.css';

type Sky = ReturnType<typeof createSky>;
const moons = ['#ffffff', '#ff8599', '#b2a1ff', '#759dff', '#46eaff', '#c4e7ff', '#ff5327', '#ac77ff', '#ffbe50', '#70ffda', '#9deaff', '#34ffbe', '#ff86c1', '#bf99ff', '#ffd860'];

export class Night {
  static async load(sky: Sky, key: DirectionalLight, pool: Pool, calm: boolean) {
    const loader = new TextureLoader();
    const [castle, clouds] = await Promise.all([loader.loadAsync(shore), loader.loadAsync(mist)]);
    clouds.wrapS = clouds.wrapT = RepeatWrapping;
    const shader = new ShaderMaterial({
      side: sky.material.side,
      depthWrite: false,
      uniforms: {
        castle: { value: castle },
        cloud: { value: clouds },
        moon: { value: new Color() },
        aspect: { value: 1 },
        time: { value: 0 },
        night: { value: 0 },
        chapter: { value: 1 },
        touch: { value: 0 },
      },
      vertexShader: sky.material.vertexShader,
      fragmentShader: skyAtNight,
    });
    return new Night(sky, key, pool, calm, shader);
  }

  private day: ShaderMaterial;
  private skin = 0;
  private to = new Color();
  private amount = 0;
  private readonly daylight = new Color('#fff4e6');
  private readonly theme = document.querySelector<HTMLMetaElement>('meta[name=theme-color]')!;

  private constructor(
    private sky: Sky,
    private key: DirectionalLight,
    private pool: Pool,
    private calm: boolean,
    readonly shader: ShaderMaterial,
  ) {
    this.day = sky.material;
  }

  set(skin: number) {
    this.skin = skin;
    if (!skin && !this.amount) this.sky.material = this.day;
    if (skin) {
      this.sky.material = this.shader;
      this.to.set(moons[skin]);
      if (!this.amount) this.shader.uniforms.moon!.value.copy(this.to);
      this.shader.uniforms.chapter!.value = skin;
    }
  }

  update(dt: number, aspect: number, heat: number) {
    if (!this.skin && !this.amount) return;
    const u = this.shader.uniforms;
    const old = this.amount;
    const step = this.calm ? 1 : dt * 0.85;
    this.amount = Math.max(0, Math.min(1, old + (this.skin ? step : -step)));
    if (this.amount >= 0.5 !== old >= 0.5) {
      document.documentElement.classList.toggle('night', this.amount >= 0.5);
      this.theme.content = this.amount >= 0.5 ? '#080922' : '#d4e9ea';
    }
    const a = this.amount * this.amount * (3 - 2 * this.amount);
    const moon: Color = u.moon!.value;
    moon.lerp(this.to, this.calm ? 1 : Math.min(1, 4 * dt));
    u.night!.value = a;
    u.aspect!.value = aspect;
    u.touch!.value = this.calm ? 0 : heat;
    if (!this.calm) u.time!.value += dt;
    this.key.color.copy(this.daylight).lerp(moon, a * 0.52);
    this.key.intensity = 2.3 + a * 0.65;
    this.pool.night(a, moon);
    if (!a) this.sky.material = this.day;
  }
}

// Work in display colours for the painted sky, then return linear light to the mirror.
const skyAtNight = /* glsl */ `
varying vec3 d;
varying vec4 screen;
uniform sampler2D castle, cloud;
uniform float time, aspect, night, chapter, touch;
uniform vec3 moon;
${AIR}

float noise(vec2 p) { return texture2D(cloud,p).r; }
float hash(vec2 p) {
  vec3 q = fract(vec3(p.xyx)*vec3(.1031,.1030,.0973));
  q += dot(q,q.yzx+33.33);
  return fract((q.x+q.y)*q.z);
}
float stars(vec2 p) {
  float h = hash(floor(p));
  vec2 q = abs(fract(p)-.2-.6*vec2(fract(h*62.0),fract(h*319.0)));
  float r = length(q);
  float star = 1.0-smoothstep(.02,.064,r);
  if (h>.967) star += .6*exp(-r*9.) + .88*exp(-min(q.x,q.y)*63.-r*6.);
  return star*smoothstep(.61,.99,h)*(.73+.27*sin(h*300.+time*2.));
}

vec3 landscape(vec2 uv) {
  float dusk = 1.-step(1.5,chapter);
  float eclipse = 1.-step(.5,abs(chapter-6.));
  vec3 glow = pow(moon,vec3(.455));
  float unit = min(1.,aspect);
  vec2 p = uv * vec2(aspect,1.) / unit;
  vec2 orb = (uv - vec2(aspect>1.0?.78:.816,.195))*vec2(aspect,1.) / unit;
  float radius = mix(.13,.092,dusk) + .008*touch;
  vec2 q = orb / radius;
  float r = length(q);
  float halo = exp(-1.85*abs(r-1.));
  float y = clamp(uv.y/.47,0.,1.);
  vec3 c = mix(vec3(.026,.028,.115),vec3(.17,.18,.44)+.26*glow,y*y);
  c += (dusk*vec3(.63,.14,.12) + .15*eclipse*vec3(1.,.04,.02))*pow(y,1.8);
  c += glow * (.16*exp(-r*.64)+.52*halo);
  float wind = time*.006;
  float fog = noise(p*vec2(.65,1.6)+vec2(wind,0.));
  float curls = noise(p*vec2(1.65,4.7)+vec2(wind*1.7,fog*.18));
  float clouds = smoothstep(.44,.94,fog*.61+curls*.39);
  float dust = noise(p*.79+fog*.18);
  float belt = exp(-8.*abs(p.x*.62+p.y*.76-.58-dust*.23));
  c += belt*glow*(.08+step(6.5,chapter)*.6)*dust;
  c += (stars(p*30.)+stars(p*71.+11.)*.58)*(.6+belt)*(1.-.75*y);
  if (chapter>6.5) {
    float wave = .18+.055*sin(p.x*3.1+time*.17)+.07*noise(vec2(p.x*.31,wind));
    float rays = noise(vec2(p.x*2.8+uv.y*.7+wind,wind));
    vec3 silk = mix(glow,vec3(.08,.98,.79),smoothstep(.15,.83,dust));
    if (chapter>8.5) silk = .54+.46*cos(7.*p.x+time*.21+vec3(0.,2.,4.));
    c += silk * (.14+.52*rays) * exp(-abs(uv.y-wave)*19.);
  }
  // Lit limb, shadow and the pitted face of the moon.
  if(r<1.02) {
    vec3 normal = vec3(q,sqrt(max(0.,1.-r*r)));
    float face = noise(q*.39+4.)*.52 + .31*noise(q*1.1) + .17*noise(q*3.8);
    float phase = mix(.85,-.37,dusk);
    float sun = dot(normal,normalize(vec3(.66,-.28,phase)));
    float lit = smoothstep(-.1,.19,sun)*(1.-eclipse);
    vec3 disk = vec3(.048,.051,.15) + glow*(lit*(.24+face)+.65*pow(r,6.)+.1*face);
    disk += (lit*.43*smoothstep(.38,.78,face)+.51*pow(r,18.));
    c = mix(c,disk,1.-smoothstep(.983,1.008,r));
  }
  if(chapter>=5.) {
    float ring = length(vec2(q.x+.34*q.y,q.y*.94));
    c += glow*(.66*exp(-180.*abs(ring-1.17))+.24*exp(-175.*abs(ring-1.23)));
  }
  c = mix(c,vec3(.2,.19,.38)+glow*(.21+.53*halo),clouds*.77);

  // Keep the towers tall on wide displays. Stretch the far mountains across the empty middle.
  float side = min(uv.x,1.-uv.x);
  float k = clamp(aspect/.75,1.,3.5);
  // Only extend the mountain pass between the two broken ends of the bridge.
  float sx = min(side*k,.5-(.5-side)*.08/(.5-.42/k));
  float h = min(.38,.58*aspect);
  vec2 st = vec2(uv.x<.5?sx:1.-sx,(.47-uv.y)/h);
  st.y += (noise(p*2.7)-.5)*.064*smoothstep(.42,.46,sx)*min(1.,k-1.);
  vec4 land = texture2D(castle,st);
  vec3 stone = land.rgb * (.53+.62*glow);
  float windows = smoothstep(.45,.83,land.r);
  stone += windows*vec3(.86,.43,.09)*(.8+.2*sin(time*2.1+st.x*367.));
  float fall = smoothstep(.4,.7,land.b)*smoothstep(.38,.64,land.g)*(1.-windows);
  float current = noise(vec2(st.x*14.,st.y*2.+time*.68));
  stone += fall*glow*(current*.8+.06);
  float veil = noise(vec2(p.x*.93-wind*1.4,uv.y*13.));
  float vapour = smoothstep(.32,.48,uv.y)*(.08+.36*veil);
  c = mix(c,stone,land.a*(1.-dusk*.56));
  c += glow*vapour;
  if (chapter>=4.) {
    vec2 wisps = vec2(p.x*12.+.23*sin(time*.8+p.y*22.),p.y*11.-time*.23);
    c += glow*stars(wisps)*smoothstep(.30,.45,uv.y)*1.6;
  }
  return c;
}
void main() {
  vec2 uv = screen.xy / screen.w * vec2(.5,-.5)+.5;
  if (cameraPosition.y < 0.) uv = vec2(1.-uv.x, .94-uv.y);
  vec3 c = uv.y > .47 ? vec3(.045,.07,.17) : landscape(uv);
  gl_FragColor = vec4(mix(air(normalize(d).y),pow(max(c,0.),vec3(2.2)),night),1.);
  #include <colorspace_fragment>
}
`;
