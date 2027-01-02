// A mason's box: simple solids in flat colours, put together into one mesh. What a colour is made of is written in front
// of it: ~ masonry, ^ one rough stone, ! light, ? light that is lit later. Nothing in front: cloth, wood, skin.
import { BoxGeometry, BufferAttribute, BufferGeometry, Color, CylinderGeometry, Euler, ExtrudeGeometry, Matrix4, Quaternion, Shape, SphereGeometry, TorusGeometry, Vector3 } from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

export type Three = readonly [number, number, number];
const KINDS: Record<string, number> = { '^': 0.4, '~': 1, '!': 2, '?': 3 };
const colour = new Color();
const place = new Matrix4();

export class Kit {
  private parts: BufferGeometry[] = [];

  add(g: BufferGeometry, paint: string, at: Three, turn: Three = [0, 0, 0], size: Three = [1, 1, 1]) {
    const part = g.index ? g.toNonIndexed() : g;
    part.deleteAttribute('uv');
    part.applyMatrix4(place.compose(new Vector3(...at), new Quaternion().setFromEuler(new Euler(...turn)), new Vector3(...size)));
    const kind = KINDS[paint[0]!] ?? 0;
    colour.set(kind ? paint.slice(1) : paint);
    const n = part.getAttribute('position').count;
    const c = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) c.set([colour.r, colour.g, colour.b], i * 3);
    part.setAttribute('color', new BufferAttribute(c, 3));
    part.setAttribute('kind', new BufferAttribute(new Float32Array(n).fill(kind), 1));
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
  cone(paint: string, r: number, h: number, at: Three, sides = 12, turn?: Three) {
    return this.tube(paint, 0.001, r, h, at, sides, turn);
  }
  ball(paint: string, r: number, at: Three, size?: Three, turn?: Three) {
    return this.add(new SphereGeometry(r, r < 0.16 ? 7 : r < 0.36 ? 11 : 16, r < 0.16 ? 5 : r < 0.36 ? 7 : 10), paint, at, turn, size);
  }
  hoop(paint: string, r: number, thick: number, at: Three, turn?: Three, arc = Math.PI * 2) {
    return this.add(new TorusGeometry(r, thick, 6, 20, arc), paint, at, turn);
  }
  /** Flat shape, `deep` thick, drawn on x and y. */
  cut(paint: string, shape: Shape, deep: number, at: Three, turn?: Three, size?: Three) {
    return this.add(new ExtrudeGeometry(shape, { depth: deep, bevelEnabled: false, curveSegments: 9 }), paint, at, turn, size);
  }
  /** A wall across the view with a pointed arch in it: half as wide as `r`, straight up to `spring`, its tip at `tip`. */
  arch(paint: string, wide: number, high: number, r: number, spring: number, tip: number, deep: number, at: Three, turn?: Three) {
    const wall = new Shape();
    const bow = spring + (tip - spring) * 0.72;
    wall.moveTo(-wide, 0).lineTo(-r, 0).lineTo(-r, spring).quadraticCurveTo(-r, bow, 0, tip).quadraticCurveTo(r, bow, r, spring).lineTo(r, 0);
    wall.lineTo(wide, 0).lineTo(wide, high).lineTo(-wide, high).lineTo(-wide, 0);
    return this.cut(paint, wall, deep, at, turn);
  }

  done() {
    const one = mergeGeometries(this.parts)!;
    this.parts = [];
    return one;
  }
}
