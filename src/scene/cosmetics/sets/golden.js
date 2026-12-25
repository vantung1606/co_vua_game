import { ball, box, cone, cyl, dome, gem, lathe, lit, ring, slab, std, warp, outline } from '../kit.js';
import { EYE, MANE, horseBust } from './horse.js';

const HALF = Math.PI / 2;
/** Gadrooned (ribbed) turning. */
const fluted = (points, ribs, depth = 0.09) =>
  warp(lathe(points, ribs * 6, 26), (v) => {
    const k = 1 + depth * (Math.abs(Math.cos((Math.atan2(v.x, v.z) * ribs) / 2)) - 0.5);
    v.x *= k;
    v.z *= k;
  });
const onion = (s, r, y, h = 1) => {
  s.add('gold', fluted([[r * 0.7, 0], [r, r * 0.45 * h], [r * 0.82, r * 1.05 * h], [r * 0.3, r * 1.6 * h], [r * 0.08, r * 2 * h], [0, r * 2.1 * h]], 12, 0.12), { at: [0, y, 0] });
  s.add('gold', ball(r * 0.13, 10, 8), { at: [0, y + r * 2.15 * h, 0] });
};
function pedestal(s, r) {
  s.add('body', lathe([[0, 0], [r, 0], [r, 0.07], [r - 0.05, 0.1]], 8));
  s.add('gold', ring(r - 0.045, 0.035, 32), { at: [0, 0.12, 0], rot: [HALF, 0, 0] });
  s.add('body', lathe([[r - 0.06, 0.1], [r - 0.09, 0.2], [r - 0.18, 0.26], [0, 0.26]], 32));
  s.around('jewel', 8, r - 0.085, () => [gem(0.035)], { y: 0.18 });
}

/** Byzantine opulence: ribbed bodies, onion domes, jewel collars. */
export default {
  magic: { w: '#fde68a', b: '#fb923c' },
  shading: { groundShade: 0.6 },
  materials: (side) => ({
    gold: side === 'w' ? std('#f2c14e', 0.22, 1, { envMapIntensity: 1.5 }) : std('#b87333', 0.26, 1, { envMapIntensity: 1.4 }),
    body: side === 'w' ? std('#f6ead0', 0.35, 0.05) : std('#1d1720', 0.3, 0.25),
    jewel: side === 'w' ? lit('#1c6fd1', '#0c3f9c', 0.6, { roughness: 0.1 }) : lit('#c3192f', '#7d0a18', 0.8, { roughness: 0.1 }),
  }),
  pieces: {
    p(s) {
      pedestal(s, 0.38);
      s.add('body', fluted([[0.2, 0], [0.22, 0.16], [0.11, 0.36], [0.17, 0.44]], 10), { at: [0, 0.25, 0] });
      s.add('gold', ring(0.17, 0.035, 24), { at: [0, 0.7, 0], rot: [HALF, 0, 0] });
      onion(s, 0.18, 0.7);
    },
    r(s) {
      pedestal(s, 0.46);
      s.add('body', cyl(0.27, 0.32, 0.58, 8), { at: [0, 0.53, 0] });
      s.around('gold', 8, 0.29, () => [slab(outline([[-0.055, 0], [0.055, 0], [0.055, 0.2], [0, 0.3], [-0.055, 0.2]]), 0.03, 0.008)], { y: 0.4 });
      s.add('gold', lathe([[0.27, 0], [0.38, 0.09], [0.38, 0.15], [0, 0.15]], 32), { at: [0, 0.8, 0] });
      s.around('gold', 8, 0.33, () => [cone(0.05, 0.15, 6)], { y: 1.0 });
      onion(s, 0.2, 0.93, 0.85);
    },
    n(s) {
      pedestal(s, 0.46);
      s.add('body', horseBust(), { at: [0, 0.24, 0.02], scale: 1.1 });
      MANE.forEach(([y, z], i) => s.add('gold', ball(0.08, 10, 8), { at: [0, 0.24 + y * 1.1, 0.04 + z * 1.1], scale: [0.7, 1.4, 1], rot: [-0.4 + i * 0.08, 0, 0] }));
      s.add('gold', slab(outline([[-0.08, 0], [0.08, 0], [0.06, 0.3], [0, 0.42], [-0.06, 0.3]]), 0.05, 0.015), { at: [0, 0.83, -0.53], rot: [0.73, 0, 0] });
      s.mirror('jewel', () => ball(0.036, 10, 8), (x) => ({ at: [x * 0.13, 0.24 + EYE[1] * 1.1, EYE[2] * 1.1] }));
      s.add('jewel', cone(0.055, 0.34, 8), { at: [0, 1.42, -0.06], rot: [0.3, 0, 0] });
      s.add('gold', ring(0.27, 0.035, 28), { at: [0, 0.52, 0.03], rot: [HALF - 0.45, 0, 0], scale: [0.86, 1.2, 1] });
      s.add('jewel', gem(0.065), { at: [0, 0.42, -0.31] });
    },
    b(s) {
      pedestal(s, 0.43);
      s.add('body', fluted([[0.23, 0], [0.24, 0.2], [0.12, 0.5], [0.12, 0.66], [0.2, 0.78]], 10), { at: [0, 0.25, 0] });
      s.add('gold', lathe([[0.2, 0], [0.25, 0.04], [0.2, 0.08]], 28), { at: [0, 1.0, 0] });
      s.around('gold', 6, 0.17, () => [cyl(0.022, 0.022, 0.2, 8)], { y: 1.15 });
      s.add('jewel', ball(0.085, 16, 12), { at: [0, 1.15, 0] });
      onion(s, 0.18, 1.24, 0.95);
    },
    q(s) {
      pedestal(s, 0.48);
      s.add('body', fluted([[0.3, 0], [0.31, 0.2], [0.13, 0.62], [0.14, 0.86], [0.24, 1.02]], 12), { at: [0, 0.25, 0] });
      s.add('gold', ring(0.155, 0.04, 24), { at: [0, 0.94, 0], rot: [HALF, 0, 0] });
      s.add('gold', lathe([[0.2, 0], [0.31, 0.14], [0.33, 0.16], [0.24, 0.1], [0, 0.1]], 32), { at: [0, 1.26, 0] });
      s.around('gold', 8, 0.3, () => [slab(outline([[-0.07, 0], [0.07, 0], [0.05, 0.13], [0, 0.24], [-0.05, 0.13]]), 0.02, 0.012), { rot: [0.2, 0, 0] }], { y: 1.38 });
      s.around('jewel', 8, 0.35, () => [ball(0.032, 8, 6)], { y: 1.64 });
      s.add('jewel', dome(0.2, 24, 10), { at: [0, 1.37, 0], scale: [1, 1.15, 1] }).add('gold', ball(0.055, 12, 10), { at: [0, 1.64, 0] });
    },
    k(s) {
      pedestal(s, 0.5);
      s.add('body', fluted([[0.32, 0], [0.32, 0.24], [0.16, 0.68], [0.17, 0.92], [0.27, 1.1]], 12), { at: [0, 0.25, 0] });
      s.add('gold', ring(0.185, 0.045, 24), { at: [0, 0.98, 0], rot: [HALF, 0, 0] });
      s.add('gold', cyl(0.31, 0.27, 0.14, 32), { at: [0, 1.4, 0] });
      s.around('jewel', 8, 0.3, () => [gem(0.045)], { y: 1.41 });
      // Four closed arches meeting under the cross: an imperial crown.
      for (let i = 0; i < 4; i++) s.add('gold', ring(0.27, 0.035, 20, 8, Math.PI), { at: [0, 1.46, 0], rot: [0, (i * Math.PI) / 4, 0] });
      s.add('jewel', dome(0.22, 24, 10), { at: [0, 1.46, 0] });
      s.add('gold', ball(0.07, 14, 10), { at: [0, 1.78, 0] }).add('gold', box(0.05, 0.22, 0.05), { at: [0, 1.93, 0] }).add('gold', box(0.17, 0.05, 0.05), { at: [0, 1.96, 0] });
    },
  },
};
