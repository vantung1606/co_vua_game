import { ball, box, cone, cyl, lathe, lit, ring, rock, slab, std, taper, outline, warp } from '../kit.js';
import { horseBust } from './horse.js';

const HALF = Math.PI / 2;
const spike = (s, r, h, opts) => s.add('body', cone(r, h, 5).translate(0, h / 2, 0), { ...opts, flat: true });

function crag(s, r) {
  s.add('body', lathe([[0, 0], [r, 0], [r - 0.03, 0.12], [r - 0.14, 0.22], [0, 0.24]], 9), { flat: true });
  s.around('body', 7, r - 0.08, (i) => [cone(0.06, 0.2 + (i % 3) * 0.06, 4).translate(0, 0.08, 0), { rot: [0.5, 0, 0], flat: true }], { y: 0.08 });
}
/** Cloth falling from a hood: ragged hem, folds. */
const robe = (r, h, folds = 9) => warp(lathe([[r, 0], [r * 0.8, h * 0.3], [r * 0.55, h * 0.7], [r * 0.48, h]], folds * 4), (v) => {
  const a = Math.atan2(v.x, v.z);
  const k = 1 + 0.11 * Math.cos(a * folds) * (1 - v.y / h);
  v.x *= k;
  v.z *= k;
  if (v.y < 0.02) v.y += 0.05 * Math.max(0, Math.sin(a * folds * 0.5));
});
const eyes = (s, y, z, gap = 0.055, r = 0.026) => s.mirror('glow', () => ball(r, 8, 6), (x) => ({ at: [x * gap, y, z], scale: [1.3, 0.7, 1] }));
const horns = (s, y, reach = 0.3, rise = 0.34, r = 0.055) => s.mirror('bone', (x) =>
  taper([[x * 0.1, y, 0], [x * (0.1 + reach * 0.7), y + 0.04, 0.03], [x * (0.1 + reach), y + rise * 0.55, 0], [x * (0.1 + reach * 0.75), y + rise, -0.06]], r));

/** Horns, thorns and cold iron with something burning inside. */
export default {
  magic: { w: '#86efac', b: '#f87171' },
  materials: (side) => ({
    body: side === 'w' ? std('#a89d90', 0.62, 0.35) : std('#2c1b22', 0.5, 0.45),
    bone: side === 'w' ? std('#efe4cd', 0.7) : std('#6b1e25', 0.5, 0.2),
    glow: side === 'w' ? lit('#9dffb8', '#35e07a', 2.4) : lit('#ff8a4c', '#ff3b14', 2.6),
  }),
  pieces: {
    p(s) {
      crag(s, 0.38);
      s.add('body', robe(0.3, 0.62), { at: [0, 0.18, 0] });
      s.add('body', slab(outline([[-0.19, -0.16], [0.19, -0.16], [0.2, 0.06], [0, 0.32], [-0.2, 0.06]], 24), 0.22, 0.05), { at: [0, 0.86, 0.02] });
      s.add('bone', ball(0.125, 14, 10), { at: [0, 0.86, -0.11], scale: [1, 1.1, 0.7] });
      eyes(s, 0.88, -0.19);
    },
    r(s) {
      crag(s, 0.46);
      s.add('body', cyl(0.25, 0.36, 0.76, 7), { at: [0, 0.56, 0], flat: true });
      s.add('body', cyl(0.4, 0.26, 0.16, 7), { at: [0, 0.98, 0], flat: true });
      s.around('body', 7, 0.35, (i) => [cone(0.075, i % 2 ? 0.26 : 0.42, 4).translate(0, 0.12, 0), { rot: [0.12, 0, 0], flat: true }], { y: 1.04 });
      s.add('glow', box(0.09, 0.26, 0.08), { at: [0, 0.6, -0.27] }).add('glow', cone(0.045, 0.09, 4), { at: [0, 0.77, -0.27] });
      s.mirror('glow', () => box(0.06, 0.17, 0.08), (x) => ({ at: [x * 0.24, 0.62, -0.14], rot: [0, x * -0.9, 0] }));
    },
    n(s) {
      crag(s, 0.46);
      s.add('body', horseBust({ faceted: true }), { at: [0, 0.17, 0.02], scale: 1.14, flat: true });
      [[1.22, 0.06], [1.12, 0.17], [0.98, 0.27], [0.8, 0.35], [0.62, 0.4]].forEach(([y, z], i) => spike(s, 0.055, 0.3 - i * 0.02, { at: [0, y, z], rot: [0.9 + i * 0.16, 0, 0] }));
      s.mirror('bone', (x) => taper([[x * 0.08, 1.16, -0.14], [x * 0.22, 1.28, -0.1], [x * 0.26, 1.42, -0.26], [x * 0.16, 1.5, -0.42]], 0.05));
      s.mirror('glow', () => ball(0.035, 8, 6), (x) => ({ at: [x * 0.115, 1.0, -0.23], scale: [1, 0.7, 1.4] }));
      s.mirror('glow', () => ball(0.02, 6, 5), (x) => ({ at: [x * 0.07, 0.73, -0.55] }));
    },
    b(s) {
      crag(s, 0.43);
      s.add('body', robe(0.34, 0.96, 10), { at: [0, 0.18, 0] });
      s.add('body', cone(0.24, 0.62, 9), { at: [0, 1.36, 0.05], rot: [0.16, 0, 0] });
      s.add('bone', ball(0.13, 14, 10), { at: [0, 1.17, -0.1], scale: [0.9, 1.25, 0.7] });
      eyes(s, 1.2, -0.185);
      // Scythe: the diagonal that a bishop needs to read at distance.
      s.add('bone', cyl(0.022, 0.026, 1.5, 7), { at: [0.3, 0.9, -0.12], rot: [0.05, 0, -0.06] });
      s.add('bone', taper([[0.34, 1.6, -0.14], [0.2, 1.74, -0.16], [-0.02, 1.74, -0.18], [-0.22, 1.58, -0.18]], 0.05), {});
      s.add('glow', rock(0.05), { at: [0.34, 1.62, -0.14] });
    },
    q(s) {
      crag(s, 0.48);
      s.add('body', robe(0.4, 0.86, 11), { at: [0, 0.18, 0] });
      s.add('body', lathe([[0.18, 0], [0.13, 0.12], [0.2, 0.3], [0.1, 0.4], [0, 0.42]], 9), { at: [0, 1.0, 0], flat: true });
      s.add('bone', ball(0.13, 16, 12), { at: [0, 1.5, -0.01], scale: [0.9, 1.15, 0.95] });
      eyes(s, 1.5, -0.12, 0.05);
      // Spider crown: eight jointed legs around the head.
      s.around('body', 8, 0.08, (i) => {
        const h = i % 2 ? 0.3 : 0.42;
        return [taper([[0, 0, 0], [0, h * 0.55, 0.14], [0, h, 0.12], [0, h * 1.25, 0.04]], 0.028, 0.003, 10, 5)];
      }, { y: 1.52 });
      s.mirror('body', (x) => taper([[x * 0.14, 1.3, 0.02], [x * 0.38, 1.44, 0.1], [x * 0.46, 1.2, 0.16], [x * 0.36, 0.9, 0.2]], 0.05));
      s.add('glow', ball(0.05, 10, 8), { at: [0, 1.22, -0.18] });
    },
    k(s) {
      crag(s, 0.5);
      s.add('body', robe(0.4, 0.9, 8), { at: [0, 0.18, 0] });
      s.add('body', cyl(0.3, 0.2, 0.42, 7), { at: [0, 1.18, 0], flat: true });
      s.mirror('body', () => rock(0.17), (x) => ({ at: [x * 0.31, 1.36, 0], scale: [1.1, 0.8, 1], flat: true }));
      s.mirror('body', () => cone(0.06, 0.26, 4), (x) => ({ at: [x * 0.36, 1.53, 0], rot: [0, 0, -x * 0.35], flat: true }));
      s.add('body', cyl(0.13, 0.17, 0.3, 8), { at: [0, 1.56, 0], flat: true }).add('body', cone(0.13, 0.12, 8), { at: [0, 1.77, 0], flat: true });
      s.add('glow', box(0.17, 0.03, 0.04), { at: [0, 1.59, -0.14] }).add('glow', box(0.025, 0.13, 0.04), { at: [0, 1.52, -0.15] });
      horns(s, 1.66, 0.26, 0.46, 0.06);
      // Greatsword planted before him.
      s.add('bone', slab(outline([[-0.05, 0.12], [0, 0], [0.05, 0.12], [0.045, 0.8], [-0.045, 0.8]]), 0.02, 0.008), { at: [0, 0.2, -0.38] });
      s.add('body', box(0.28, 0.05, 0.06), { at: [0, 1.02, -0.38] }).add('body', cyl(0.025, 0.025, 0.2, 7), { at: [0, 1.14, -0.38] });
      s.add('glow', ball(0.04, 10, 8), { at: [0, 1.27, -0.38] });
      s.add('body', ring(0.2, 0.03, 7, 4), { at: [0, 0.98, 0], rot: [HALF, 0, 0], flat: true });
    },
  },
};
