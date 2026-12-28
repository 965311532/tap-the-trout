// A small seven-point crown. One mesh for the beaten gold, the two rolled rims and the stones.
// The head is a rigid part of the rig. Ride its fifth joint, including the breathing of the trout.
import { BufferAttribute, BufferGeometry, Color, DoubleSide, Mesh, MeshStandardMaterial, type Group } from 'three';
import type { Rig } from './rig';

type Point = [number, number, number];

function crown() {
  const vertices: number[] = [];
  const colours: number[] = [];
  const gold = new Color('#ffbb35'),
    rim = new Color('#ffec91'),
    ruby = new Color('#e21754');
  function face(colour: Color, ...corners: Point[]) {
    for (let i = 2; i < corners.length; i++) {
      vertices.push(...corners[0]!, ...corners[i - 1]!, ...corners[i]!);
      for (let k = 0; k < 3; k++) colours.push(colour.r, colour.g, colour.b);
    }
  }
  const point = (i: number, radius: number, y: number): Point => {
    const theta = (i * Math.PI) / 14;
    return [Math.sin(theta) * radius, y, Math.cos(theta) * radius];
  };
  for (let i = 0; i < 28; i++) {
    const edge = (j: number) => (j % 4 === 0 ? point(j, 0.38, 0.43) : point(j, 0.301, j % 2 ? 0.215 : 0.18));
    face(gold, point(i, 0.27, 0), point(i + 1, 0.27, 0), edge(i + 1), edge(i));
    for (const y of [0.015, 0.137]) {
      const r = 0.279 + 0.18 * y;
      face(rim, point(i, r, y), point(i + 1, r, y), point(i + 1, r + 0.018, y + 0.018), point(i, r + 0.018, y + 0.018));
      face(gold, point(i, r + 0.018, y + 0.018), point(i + 1, r + 0.018, y + 0.018), point(i + 1, r, y + 0.04), point(i, r, y + 0.04));
    }
    if (i % 4 === 0) {
      const stone = [point(i, 0.31, 0.05), point(i + 0.76, 0.312, 0.13), point(i, 0.33, 0.23), point(i - 0.76, 0.312, 0.13)];
      for (let j = 0; j < 4; j++) face(ruby, stone[j]!, stone[(j + 1) % 4]!, point(i, 0.364, 0.13));
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(vertices), 3));
  geometry.setAttribute('color', new BufferAttribute(new Float32Array(colours), 3));
  geometry.computeVertexNormals();
  return new Mesh(geometry, new MeshStandardMaterial({ vertexColors: true, side: DoubleSide, metalness: 0.76, roughness: 0.2 }));
}

export function coronation(trout: Group, rig: Rig) {
  const jewel = crown();
  trout.add(jewel);
  return (skin: number) => {
    jewel.visible = skin >= 8;
    if (!jewel.visible) return;
    const q = rig.uTurn.value[5]!;
    const p = rig.uSpine.value[5]!;
    jewel.quaternion.set(q.x, q.y, q.z, q.w);
    jewel.position.set(0, 0.485 * p.w, 0).applyQuaternion(jewel.quaternion);
    jewel.position.set(jewel.position.x + p.x, jewel.position.y + p.y, jewel.position.z + p.z);
    jewel.rotateZ(0.24);
  };
}
