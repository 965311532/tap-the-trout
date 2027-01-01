// A box of wooden blocks: simple solids in flat colours, glued into one mesh.
import { BoxGeometry, BufferAttribute, BufferGeometry, Color, CylinderGeometry, ExtrudeGeometry, Matrix4, Path, Quaternion, Shape, SphereGeometry, TorusGeometry, Vector3, Euler } from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

type Three = readonly [number, number, number];
const colour = new Color();
const place = new Matrix4();

export class Kit {
  private parts: BufferGeometry[] = [];

  add(g: BufferGeometry, paint: string, at: Three, turn: Three = [0, 0, 0], size: Three = [1, 1, 1]) {
    const part = g.index ? g.toNonIndexed() : g;
    part.deleteAttribute('uv');
    part.applyMatrix4(place.compose(new Vector3(...at), new Quaternion().setFromEuler(new Euler(...turn)), new Vector3(...size)));
    return this.dye(part, paint);
  }
  private dye(part: BufferGeometry, paint: string) {
    colour.set(paint);
    const n = part.getAttribute('position').count;
    const c = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) c.set([colour.r, colour.g, colour.b], i * 3);
    part.setAttribute('color', new BufferAttribute(c, 3));
    this.parts.push(part);
    return this;
  }
  /** Standing on `at`. */
  box(paint: string, w: number, h: number, d: number, at: Three, turn?: Three) {
    return this.add(new BoxGeometry(w, h, d).translate(0, h / 2, 0), paint, at, turn);
  }
  tube(paint: string, top: number, bottom: number, h: number, at: Three, sides = 12, turn?: Three) {
    return this.add(new CylinderGeometry(top, bottom, h, sides).translate(0, h / 2, 0), paint, at, turn);
  }
  cone(paint: string, r: number, h: number, at: Three, sides = 16, turn?: Three) {
    return this.tube(paint, 0.001, r, h, at, sides, turn);
  }
  ball(paint: string, r: number, at: Three, size?: Three, turn?: Three) {
    return this.add(new SphereGeometry(r, r < 0.3 ? 8 : r < 0.8 ? 14 : 24, r < 0.3 ? 5 : r < 0.8 ? 9 : 14), paint, at, turn, size);
  }
  hoop(paint: string, r: number, thick: number, at: Three, turn?: Three, arc = Math.PI * 2) {
    return this.add(new TorusGeometry(r, thick, 6, 18, arc), paint, at, turn);
  }
  /** Flat shape, `deep` thick, drawn on x and y. */
  cut(paint: string, shape: Shape, deep: number, at: Three, turn?: Three, size?: Three) {
    return this.add(new ExtrudeGeometry(shape, { depth: deep, bevelEnabled: false, curveSegments: 8 }), paint, at, turn, size);
  }
  /** A wall with round arches along z, seen from the road; dark behind. */
  arcade(paint: string, inside: string, x: number, z: number, long: number, tall: number, arches: number, opening = 0.62) {
    const wall = new Shape([[0, 0], [long, 0], [long, tall], [0, tall]].map(([a, b]) => ({ x: a!, y: b! }) as never));
    const wide = long / arches;
    const r = (wide * opening) / 2;
    const spring = tall * 0.62 - r;
    for (let i = 0; i < arches; i++) {
      const mid = (i + 0.5) * wide;
      const hole = new Path();
      hole.moveTo(mid - r, 0.02).lineTo(mid + r, 0.02).lineTo(mid + r, spring).absarc(mid, spring, r, 0, Math.PI, false).lineTo(mid - r, 0.02);
      wall.holes.push(hole);
    }
    const side = Math.sign(x);
    this.cut(paint, wall, 1, [x + (side > 0 ? 0 : -1), 0, z], [0, -Math.PI / 2, 0], [1, 1, 1]);
    return this.box(inside, 0.2, tall - 0.1, long, [x + side * 2.6, 0, z + long / 2]);
  }

  /** The finished piece, standing on `floor`. `times` along z, `every` apart. */
  done(floor = 0, times = 1, every = 0) {
    const one = mergeGeometries(this.parts)!;
    this.parts = [];
    one.translate(0, floor, 0);
    if (times === 1) return one;
    const all = mergeGeometries(Array.from({ length: times }, (_, i) => one.clone().translate(0, 0, -i * every)))!;
    return all;
  }
}
