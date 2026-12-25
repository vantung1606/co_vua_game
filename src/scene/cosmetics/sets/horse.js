import * as THREE from 'three';
import { mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { outline, warp } from '../kit.js';

const PROFILE = [
  [-0.27, 0], [0.26, 0], [0.3, 0.1], [0.26, 0.25], [0.14, 0.39], [0.075, 0.52], [0.12, 0.575], [0.24, 0.52], [0.37, 0.42],
  [0.46, 0.4], [0.505, 0.46], [0.48, 0.55], [0.37, 0.68], [0.265, 0.81], [0.215, 0.91], [0.17, 1.03], [0.08, 0.94], [-0.05, 0.92],
  [-0.19, 0.82], [-0.29, 0.66], [-0.335, 0.46], [-0.335, 0.24], [-0.3, 0.09],
];
const FACETED = [
  [-0.28, 0], [0.28, 0], [0.3, 0.16], [0.09, 0.47], [0.15, 0.57], [0.4, 0.4], [0.51, 0.47], [0.43, 0.65],
  [0.24, 0.84], [0.18, 1.03], [0.04, 0.92], [-0.18, 0.82], [-0.34, 0.5], [-0.33, 0.16],
];

/** Horse bust looking toward -Z, 1 unit tall. `faceted` keeps hard planes for crystal and ice. */
export function horseBust({ faceted = false, width = 1 } = {}) {
  const bevel = faceted ? 0.055 : 0.068;
  let geo = new THREE.ExtrudeGeometry(outline(faceted ? FACETED : PROFILE, faceted ? 0 : 84), {
    depth: 0.05, bevelEnabled: true, bevelSize: bevel, bevelOffset: -bevel, bevelThickness: 0.13, bevelSegments: faceted ? 1 : 6, steps: 1,
  }).translate(0, 0, -0.025);
  if (!faceted) {
    geo.deleteAttribute('uv');
    geo.deleteAttribute('normal');
    geo = mergeVertices(geo, 1e-4);
  }
  warp(geo, (v) => {
    // Broad shoulders, full cheek, slim muzzle: turns the cut-out into a body.
    const chest = 1.6 - 0.7 * THREE.MathUtils.smoothstep(v.y, 0.05, 0.55);
    const cheek = 1 + 0.3 * Math.exp(-((v.x - 0.13) ** 2 + (v.y - 0.68) ** 2) / 0.02);
    const muzzle = 1 - 0.3 * THREE.MathUtils.smoothstep(v.x, 0.2, 0.5) * THREE.MathUtils.smoothstep(v.y, 0.3, 0.45);
    v.z *= chest * cheek * muzzle * width;
  });
  return geo.rotateY(Math.PI / 2);
}

/** Points down the back of the neck, for manes: [y, z] with -Z forward. */
export const MANE = [[0.97, -0.05], [0.94, 0.07], [0.85, 0.18], [0.73, 0.27], [0.59, 0.325], [0.44, 0.35], [0.29, 0.35]];
export const EYE = [0.1, 0.74, -0.22];
