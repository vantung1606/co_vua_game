import * as THREE from 'three';
import { outline, slab, TAU } from '../kit.js';

/** Upper face of every arena floor. */
export const FLOOR = -0.055;

export const polygon = (sides, r, turn = 0) => outline(Array.from({ length: sides }, (_, i) => {
  const a = turn + (i / sides) * TAU;
  return [Math.sin(a) * r, Math.cos(a) * r];
}));
export const disc = (r) => new THREE.Shape().absarc(0, 0, r, 0, TAU);

/** Flat slab with its top at `top`; `hole` cuts an opening. */
export function deck(shape, top = FLOOR, height = 0.5, hole = null, bevel = 0) {
  if (hole) shape.holes.push(new THREE.Path(hole.getPoints(48).reverse()));
  const geo = new THREE.ExtrudeGeometry(shape, { depth: height, bevelEnabled: false, curveSegments: 40 });
  return (bevel ? slab(shape, height - bevel * 2, bevel, 1).translate(0, 0, height / 2) : geo).rotateX(-Math.PI / 2).translate(0, top - height, 0);
}

/** Wall panel in the XY plane with an arched opening: `kind` round, horseshoe or pointed. */
export function archway(w, h, open, spring, depth, kind = 'round') {
  const shape = outline([[-w / 2, 0], [w / 2, 0], [w / 2, h], [-w / 2, h]]);
  const r = open / 2;
  const hole = new THREE.Path();
  hole.moveTo(-r, 0.001);
  hole.lineTo(-r, spring);
  if (kind === 'pointed') {
    hole.quadraticCurveTo(-r, spring + r * 1.1, 0, spring + r * 1.9);
    hole.quadraticCurveTo(r, spring + r * 1.1, r, spring);
  } else if (kind === 'horseshoe') {
    const k = 0.5;
    hole.absarc(0, spring + r * 1.12 * Math.sin(k), r * 1.12, Math.PI + k, -k, true);
    hole.lineTo(r, spring);
  } else hole.absarc(0, spring, r, Math.PI, 0, true);
  hole.lineTo(r, 0.001);
  shape.holes.push(hole);
  return new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: false, curveSegments: 14 }).translate(0, 0, -depth / 2);
}

/** Catenary points between two anchors. */
export const sag = (a, b, drop, n = 7) => Array.from({ length: n }, (_, i) => {
  const t = i / (n - 1);
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t - drop * 4 * t * (1 - t), a[2] + (b[2] - a[2]) * t];
});
