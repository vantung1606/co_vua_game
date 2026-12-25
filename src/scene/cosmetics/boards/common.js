import * as THREE from 'three';
import { outline, seeded, slab, TAU } from '../kit.js';

export const SQUARE = 1.6;
export const HALF = SQUARE * 4;
/** Coordinates are printed on the band between HALF and FRAME, just above FRAME_TOP. */
export const FRAME = 7.2;
export const FRAME_TOP = -0.045;
/** Every sculpted board stands this far above the ground around it. */
export const DAIS = 0.6;

/** Square outline with rounded (`r`), chamfered (`cut`) or plain corners. */
export function squareShape(half, { r = 0, cut = 0 } = {}) {
  if (cut) {
    const h = half;
    const c = h - cut;
    return outline([[-c, -h], [c, -h], [h, -c], [h, c], [c, h], [-c, h], [-h, c], [-h, -c]]);
  }
  const shape = new THREE.Shape();
  if (!r) return outline([[-half, -half], [half, -half], [half, half], [-half, half]]);
  const c = half - r;
  shape.moveTo(-c, -half).lineTo(c, -half).absarc(c, -c, r, -TAU / 4, 0).lineTo(half, c).absarc(c, c, r, 0, TAU / 4);
  shape.lineTo(-c, half).absarc(-c, c, r, TAU / 4, TAU / 2).lineTo(-half, -c).absarc(-c, -c, r, TAU / 2, TAU * 0.75);
  return shape;
}

/** Horizontal plate whose upper face is exactly at `top`. UVs are in world units. */
export function plate(shape, top, height, bevel = 0) {
  const geo = slab(shape, Math.max(0.001, height - bevel * 2), bevel, 1);
  return geo.rotateX(-Math.PI / 2).translate(0, top - height / 2, 0);
}

/** Flat band around the squares, open in the middle. */
export function frame(inner, outer, top, height, { bevel = 0.02, r = 0, cut = 0, innerCut = 0 } = {}) {
  const shape = squareShape(outer - bevel, { r, cut });
  shape.holes.push(new THREE.Path(squareShape(inner + bevel, { cut: innerCut }).getPoints().reverse()));
  return plate(shape, top, height, bevel);
}

/**
 * Lays the 64 squares. `shape(rnd, light)` returns an outline centred on the
 * origin; the top face always ends up flush at y = 0 so markers sit on it.
 */
export function tiles(s, { shape, height = 0.12, bevel = 0.02, seed = 5, turn = false, light = 'light', dark = 'dark' }) {
  const rnd = seeded(seed);
  for (let rank = 0; rank < 8; rank++) {
    for (let file = 0; file < 8; file++) {
      const isLight = (file + rank) % 2 === 1;
      const geo = plate(shape(rnd, isLight), 0, height, bevel);
      // Keep each square inside one repeat of its texture (about 0.3 per unit): no seams.
      const du = (0.26 + rnd() * 0.48) / 0.3;
      const dv = (0.26 + rnd() * 0.48) / 0.3;
      const uv = geo.attributes.uv;
      for (let i = 0; i < uv.count; i++) {
        const [u, v] = turn && isLight ? [uv.getY(i), uv.getX(i)] : [uv.getX(i), uv.getY(i)];
        uv.setXY(i, u + du, v + dv);
      }
      s.add(isLight ? light : dark, geo, { at: [(file - 3.5) * SQUARE, 0, (3.5 - rank) * SQUARE], tint: `hsl(0,0%,${88 + rnd() * 12}%)` });
    }
  }
}

export const corners = (offset, fn) => [[-1, -1], [1, -1], [1, 1], [-1, 1]].forEach(([x, z], i) => fn(x * offset, z * offset, i, [x, z]));

/** `count` spots along each of the four sides at distance `d`; fn(x, z, yaw, index). */
export function sides(count, d, span, fn) {
  for (let side = 0; side < 4; side++) {
    const yaw = (side * TAU) / 4;
    for (let i = 0; i < count; i++) {
      const t = count === 1 ? 0 : (i / (count - 1) - 0.5) * span * 2;
      fn(Math.cos(yaw) * t + Math.sin(yaw) * d, -Math.sin(yaw) * t + Math.cos(yaw) * d, yaw, side * count + i);
    }
  }
}
