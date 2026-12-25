import { ball, box, cone, cyl, dome, glass, lathe, lit, rock, seeded, std, warp } from '../kit.js';
import { horseBust } from './horse.js';

const flat = true;
/** Lumpy snow resting on a ledge. */
const snow = (r, seed = 1) => {
  const rnd = seeded(seed);
  const phase = rnd() * 6;
  return warp(dome(r, 22, 8), (v) => {
    const a = Math.atan2(v.x, v.z);
    const k = 1 + 0.09 * Math.sin(a * 5 + phase) + 0.05 * Math.sin(a * 9);
    v.x *= k;
    v.z *= k;
    v.y *= 0.5;
  });
};
function drift(s, r) {
  s.add('snow', lathe([[0, 0], [r, 0], [r + 0.02, 0.05], [r - 0.06, 0.13], [0, 0.17]], 26));
  s.around('ice', 9, r - 0.05, (i) => [cone(0.055, 0.16 + ((i * 7) % 4) * 0.05, 5).translate(0, 0.06, 0), { rot: [0.28, 0, 0], flat }], { y: 0.06 });
}
const spire = (s, r, h, opts = {}) => s.add('ice', cone(r, h, 5).translate(0, h / 2, 0), { ...opts, flat });
/** Icicles hanging from a rim. */
const fringe = (s, n, radius, y, h) => s.around('ice', n, radius, (i) => [cone(0.03, h * (0.6 + ((i * 5) % 4) * 0.18), 5).rotateX(Math.PI).translate(0, -h * 0.4, 0), { flat }], { y });
/** Six-armed snowflake in the XY plane. */
function flake(s, r, at, w = 0.028) {
  for (let i = 0; i < 6; i++) {
    const a = (i * Math.PI) / 3;
    const spin = (geo, x, y, tilt = 0) => s.add('snow', geo, { at: [at[0] + Math.sin(a) * y + Math.cos(a) * x, at[1] + Math.cos(a) * y - Math.sin(a) * x, at[2]], rot: [0, 0, -a + tilt] });
    spin(box(w, r, w), 0, r / 2);
    spin(box(w * 0.8, r * 0.36, w * 0.8), r * 0.13, r * 0.72, -0.9);
    spin(box(w * 0.8, r * 0.36, w * 0.8), -r * 0.13, r * 0.72, 0.9);
  }
  s.add('core', rock(w * 1.8), { at });
}

/** Frozen, not cut: icicles, frost and snow caps. */
export default {
  magic: { w: '#bae6fd', b: '#38bdf8' },
  shading: { groundShade: 0.72 },
  materials: (side) => ({
    ice: side === 'w' ? glass('#dcf3fc', 0.86, { roughness: 0.28, emissive: '#8fc7e0', emissiveIntensity: 0.12 }) : glass('#1f5f8e', 0.92, { roughness: 0.22, emissive: '#0b3a66', emissiveIntensity: 0.35 }),
    snow: side === 'w' ? std('#ffffff', 0.95) : std('#a9c9de', 0.9),
    core: side === 'w' ? lit('#e0f7ff', '#8fdcff', 1.1) : lit('#7fe0ff', '#1aa7ff', 1.9),
  }),
  pieces: {
    p(s) {
      drift(s, 0.38);
      spire(s, 0.2, 0.62, { at: [0, 0.1, 0] });
      s.add('ice', ball(0.22, 14, 10), { at: [0, 0.76, 0] }).add('core', rock(0.08), { at: [0, 0.76, 0] });
      s.add('snow', snow(0.2, 3), { at: [0, 0.84, 0], scale: [1, 1.5, 1] });
    },
    r(s) {
      drift(s, 0.46);
      s.add('ice', cyl(0.27, 0.35, 0.74, 10), { at: [0, 0.5, 0], flat });
      s.add('snow', lathe([[0.26, 0], [0.37, 0.06], [0.37, 0.14], [0.3, 0.18], [0, 0.18]], 24), { at: [0, 0.84, 0] });
      fringe(s, 14, 0.34, 0.86, 0.24);
      s.around('ice', 5, 0.28, () => [box(0.17, 0.2, 0.13), { flat }], { y: 1.1 });
      s.around('snow', 5, 0.28, (i) => [snow(0.115, i + 2)], { y: 1.18 });
      s.add('core', dome(0.09, 12, 8), { at: [0, 0.42, -0.31], scale: [1, 1.7, 0.5] });
    },
    n(s) {
      drift(s, 0.46);
      s.add('ice', horseBust({ faceted: true }), { at: [0, 0.13, 0.02], scale: 1.12, flat });
      // Mane blown back into icicles, snow along the crest.
      [[1.12, 0.1, 0.36], [0.98, 0.22, 0.4], [0.82, 0.31, 0.38], [0.64, 0.38, 0.32], [0.48, 0.4, 0.26]].forEach(([y, z, h]) => spire(s, 0.055, h, { at: [0, y, z], rot: [1.75, 0, 0] }));
      [[1.18, -0.04, 0.09], [1.07, 0.1, 0.12], [0.93, 0.22, 0.12]].forEach(([y, z, r], i) => s.add('snow', snow(r, i + 8), { at: [0, y, z], rot: [0.6, 0, 0], scale: [1, 1.4, 1.2] }));
      s.mirror('core', () => ball(0.032, 8, 6), (x) => ({ at: [x * 0.13, 0.95, -0.22] }));
    },
    b(s) {
      drift(s, 0.43);
      s.add('ice', cone(0.27, 1.0, 7), { at: [0, 0.6, 0], flat });
      [0.42, 0.68, 0.92].forEach((y, i) => {
        s.add('snow', lathe([[0, 0.1], [0.3 - i * 0.07, 0], [0.27 - i * 0.07, 0.06], [0, 0.2]], 20), { at: [0, y, 0] });
        fringe(s, 10 - i * 2, 0.27 - i * 0.07, y + 0.02, 0.14);
      });
      spire(s, 0.09, 0.46, { at: [0, 1.04, 0] });
      s.add('core', rock(0.075), { at: [0, 1.5, 0], scale: [0.7, 1.4, 0.7] });
    },
    q(s) {
      drift(s, 0.48);
      s.add('ice', lathe([[0.36, 0], [0.24, 0.36], [0.13, 0.74], [0.15, 0.92], [0.24, 1.04], [0, 1.06]], 11), { at: [0, 0.12, 0], flat });
      s.add('snow', lathe([[0.14, 0], [0.25, 0.05], [0.23, 0.1], [0, 0.12]], 22), { at: [0, 1.12, 0] });
      fringe(s, 12, 0.22, 1.15, 0.2);
      s.add('ice', ball(0.13, 12, 10), { at: [0, 1.33, 0] });
      flake(s, 0.36, [0, 1.52, 0.1]);
    },
    k(s) {
      drift(s, 0.5);
      s.add('ice', cyl(0.18, 0.36, 1.16, 6), { at: [0, 0.7, 0], flat });
      s.add('snow', lathe([[0.17, 0], [0.33, 0.07], [0.31, 0.16], [0, 0.2]], 24), { at: [0, 1.2, 0] });
      fringe(s, 14, 0.3, 1.24, 0.3);
      // Crown of ice spires, tallest in the middle.
      s.around('ice', 7, 0.23, (i) => [cone(0.065, i % 2 ? 0.34 : 0.5, 5).translate(0, 0.17, 0), { rot: [0.14, 0, 0], flat }], { y: 1.34 });
      spire(s, 0.11, 0.78, { at: [0, 1.32, 0] });
      s.add('core', rock(0.09), { at: [0, 1.5, -0.19] });
      flake(s, 0.2, [0, 0.86, -0.32], 0.02);
    },
  },
};
