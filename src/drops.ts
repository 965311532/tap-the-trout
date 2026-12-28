// Water thrown off the trout. Every drop flies, stretches, and rings the pool where it lands.
import { Color, DynamicDrawUsage, IcosahedronGeometry, InstancedMesh, Matrix4, Quaternion, ShaderMaterial, Vector3, Vector4 } from 'three';

const MANY = 260;
const GRAVITY = 17;
const UP = new Vector3(0, 1, 0);

export class Drops {
  readonly mesh: InstancedMesh;
  water = -2.4;
  onLand: (x: number, z: number, size: number, speed: number) => void = () => {};
  private readonly tint = { value: new Vector4(0, 0, 0, 0) };
  private readonly place = Array.from({ length: MANY }, () => new Vector3());
  private readonly speed = Array.from({ length: MANY }, () => new Vector3());
  private readonly size = new Float32Array(MANY);
  private readonly age = new Float32Array(MANY);
  private next = 0;
  private flying = 0;
  private readonly m = new Matrix4();
  private readonly q = new Quaternion();
  private readonly s = new Vector3();
  private readonly d = new Vector3();

  constructor() {
    const material = new ShaderMaterial({
      transparent: true,
      uniforms: { uTint: this.tint },
      vertexShader: `varying vec3 n; varying vec3 v;
        void main() {
          vec4 p = modelViewMatrix * instanceMatrix * vec4(position, 1.0);
          mat3 m = mat3(instanceMatrix);
          n = normalize(normalMatrix * (m * (normal / vec3(dot(m[0], m[0]), dot(m[1], m[1]), dot(m[2], m[2])))));
          v = normalize(-p.xyz);
          gl_Position = projectionMatrix * p;
        }`,
      // A drop shows the world upside down, with a bright rim and one hard glint.
      fragmentShader: `varying vec3 n; varying vec3 v; uniform vec4 uTint;
        void main() {
          vec3 N = normalize(n);
          float lean = 1.0 - max(dot(N, normalize(v)), 0.0);
          vec3 c = mix(vec3(0.93, 0.98, 0.97), vec3(0.20, 0.47, 0.52), smoothstep(-0.75, 0.6, N.y + 0.25 * N.x));
          c = mix(c, vec3(0.75, 0.9, 0.92), smoothstep(0.55, 1.0, lean) * 0.8);
          c = mix(c, uTint.rgb * (0.55 + 0.75 * c.g), uTint.a);
          c += smoothstep(0.93, 0.965, dot(N, normalize(vec3(-0.45, 0.62, 0.64)))) * 1.2;
          gl_FragColor = vec4(c, 0.94);
          #include <colorspace_fragment>
        }`,
    });
    this.mesh = new InstancedMesh(new IcosahedronGeometry(1, 2), material, MANY);
    this.mesh.instanceMatrix.setUsage(DynamicDrawUsage);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 6;
    this.mesh.count = 0;
  }

  /** Colours what flies off a skin. */
  dye([colour, much]: [string, number]) {
    const { r, g, b } = new Color(colour);
    this.tint.value.set(r, g, b, much);
  }

  add(x: number, y: number, z: number, vx: number, vy: number, vz: number, size: number) {
    const i = this.next;
    this.next = (i + 1) % MANY;
    if (!this.size[i]) this.flying++;
    this.place[i]!.set(x, y, z);
    this.speed[i]!.set(vx, vy, vz);
    this.size[i] = size;
    this.age[i] = 0;
  }

  update(dt: number) {
    if (!this.flying && !this.mesh.count) return;
    let n = 0;
    for (let i = 0; i < MANY; i++) {
      const size = this.size[i]!;
      if (!size) continue;
      const p = this.place[i]!;
      const v = this.speed[i]!;
      this.age[i]! += dt;
      v.y -= GRAVITY * dt;
      // Small ones are slowed by the air.
      v.multiplyScalar(1 - Math.min(0.5, (dt * 0.035) / size));
      p.addScaledVector(v, dt);
      if (p.y < this.water) {
        this.size[i] = 0;
        this.flying--;
        this.onLand(p.x, p.z, size, -v.y);
        continue;
      }
      const speed = v.length();
      const long = 1 + Math.min(1.5, speed * 0.1) * Math.min(1, this.age[i]! * 9);
      const wobble = 1 + 0.16 * Math.sin(this.age[i]! * 34 + i) * Math.exp(-this.age[i]! * 3);
      this.q.setFromUnitVectors(UP, this.d.copy(v).divideScalar(speed || 1));
      const thin = size / Math.sqrt(long);
      this.m.compose(p, this.q, this.s.set(thin * wobble, size * long, thin / wobble));
      this.mesh.setMatrixAt(n++, this.m);
    }
    this.mesh.count = n;
    this.mesh.instanceMatrix.needsUpdate = true;
  }
}
