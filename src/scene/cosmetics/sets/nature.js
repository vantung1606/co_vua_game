import { ball, cone, cyl, dome, lathe, lit, outline, ring, seeded, slab, std, taper, warp } from '../kit.js';
import { horseBust } from './horse.js';

const HALF = Math.PI / 2;
const leaf = (l, w) => warp(slab(outline([[0, 0], [w * 0.5, l * 0.35], [w * 0.38, l * 0.72], [0, l], [-w * 0.38, l * 0.72], [-w * 0.5, l * 0.35]], 20), 0.012, 0.004, 1), (v) => {
  v.z -= Math.abs(v.x) * 0.35 + (v.y / l) ** 2 * l * 0.22;
});
const bark = (points, seed = 1, seg = 26) => {
  const p = seeded(seed)() * 6;
  return warp(lathe(points, seg, 18), (v) => {
    const a = Math.atan2(v.x, v.z);
    const k = 1 + 0.07 * Math.sin(a * 7 + p + v.y * 3) + 0.04 * Math.sin(a * 13 - v.y * 5);
    v.x *= k;
    v.z *= k;
  });
};
function mound(s, r, seed) {
  s.add('moss', warp(lathe([[0, 0], [r, 0], [r, 0.06], [r - 0.07, 0.14], [0, 0.2]], 24), (v) => { v.y *= 1 + 0.18 * Math.sin(v.x * 17 + seed) * Math.cos(v.z * 15); }));
  s.around('leaf', 7, r - 0.1, (i) => [leaf(0.2 + (i % 3) * 0.04, 0.1), { rot: [-0.75, 0, 0], flat: false }], { y: 0.1, start: seed });
  s.around('petal', 3, r - 0.05, () => [ball(0.035, 8, 6)], { y: 0.14, start: seed * 1.7 });
}
const antler = (s, y, z, size) => s.mirror('wood', (x) => taper([[x * 0.06, y, z], [x * 0.2 * size, y + 0.12 * size, z + 0.04], [x * 0.32 * size, y + 0.34 * size, z], [x * 0.24 * size, y + 0.56 * size, z - 0.04]], 0.032, 0.01))
  .mirror('wood', (x) => taper([[x * 0.24 * size, y + 0.18 * size, z + 0.03], [x * 0.36 * size, y + 0.2 * size, z - 0.05], [x * 0.44 * size, y + 0.34 * size, z - 0.08]], 0.022, 0.006, 10))
  .mirror('wood', (x) => taper([[x * 0.31 * size, y + 0.32 * size, z], [x * 0.18 * size, y + 0.42 * size, z - 0.06], [x * 0.12 * size, y + 0.52 * size, z - 0.08]], 0.02, 0.006, 10));

/** Everything is grown: caps, buds, bark, antlers. */
export default {
  magic: { w: '#bef264', b: '#e879f9' },
  materials: (side) => ({
    wood: side === 'w' ? std('#b8935f', 0.9) : std('#4a3140', 0.88),
    moss: side === 'w' ? std('#7fa24b', 1) : std('#4b4a63', 1),
    leaf: side === 'w' ? std('#94c14f', 0.75, 0, { side: 2 }) : std('#6b4b86', 0.75, 0, { side: 2 }),
    petal: side === 'w' ? std('#fff3d2', 0.6, 0, { side: 2 }) : std('#c0478a', 0.6, 0, { side: 2 }),
    glow: side === 'w' ? lit('#ffe27a', '#ffc83d', 1.3) : lit('#c99bff', '#a34dff', 1.8),
  }),
  pieces: {
    p(s) {
      mound(s, 0.38, 1);
      s.add('petal', lathe([[0.13, 0], [0.09, 0.24], [0.11, 0.48]], 16, 10), { at: [0, 0.13, 0] });
      s.add('petal', cyl(0.2, 0.12, 0.05, 20), { at: [0, 0.6, 0] });
      s.add('leaf', dome(0.31, 26, 12), { at: [0, 0.62, 0], scale: [1, 1.15, 1] });
      s.around('petal', 6, 0.225, () => [ball(0.045, 8, 6)], { y: 0.81 }).add('petal', ball(0.055, 8, 6), { at: [0.03, 0.965, -0.03] });
    },
    r(s) {
      // Hollow stump: lit door, window, ring of shoots as battlements.
      mound(s, 0.47, 2);
      s.add('wood', bark([[0.42, 0], [0.31, 0.16], [0.28, 0.5], [0.33, 0.82], [0.36, 0.86]], 3), { at: [0, 0.1, 0] });
      s.add('petal', cyl(0.33, 0.33, 0.03, 26), { at: [0, 0.95, 0] });
      [0.09, 0.17, 0.25].forEach((r) => s.add('wood', ring(r, 0.012, 26, 5), { at: [0, 0.97, 0], rot: [HALF, 0, 0] }));
      s.around('wood', 7, 0.32, (i) => [cyl(0.055, 0.07, 0.17 + (i % 2) * 0.08, 7)], { y: 1.02 });
      s.around('leaf', 7, 0.34, () => [leaf(0.22, 0.12), { rot: [-0.5, 0, 0] }], { y: 1.05, start: 0.4 });
      s.add('glow', dome(0.1, 14, 8), { at: [0, 0.28, -0.29], scale: [1, 2.1, 0.45] }).add('glow', ball(0.055, 10, 8), { at: [0.12, 0.74, -0.27], scale: [1, 1, 0.5] });
      s.add('petal', dome(0.1, 14, 6), { at: [-0.3, 0.55, -0.12], scale: [1, 0.5, 1] });
    },
    n(s) {
      // Stag spirit.
      mound(s, 0.46, 3);
      s.add('wood', horseBust({ width: 0.9 }), { at: [0, 0.12, 0.02], scale: 1.0 });
      antler(s, 1.02, -0.08, 0.95);
      [[0.9, 0.12], [0.76, 0.23], [0.6, 0.3], [0.44, 0.34]].forEach(([y, z], i) => s.add('leaf', leaf(0.3, 0.17), { at: [0, y, z], rot: [1.9 + i * 0.12, 0, 0] }));
      s.around('leaf', 9, 0.24, () => [leaf(0.24, 0.13), { rot: [2.5, 0, 0] }], { y: 0.45 });
      s.mirror('glow', () => ball(0.032, 10, 8), (x) => ({ at: [x * 0.115, 0.86, -0.2] }));
      s.mirror('leaf', () => leaf(0.2, 0.1), (x) => ({ at: [x * 0.09, 0.98, -0.06], rot: [0.2, 0, -x * 1.2] }));
    },
    b(s) {
      // Closed bud on a stem, one petal parting like the mitre's cut.
      mound(s, 0.43, 4);
      s.add('leaf', taper([[0, 0.1, 0], [0.05, 0.45, 0.03], [-0.03, 0.75, 0.02], [0, 1.0, 0]], 0.095, 0.06));
      s.mirror('leaf', () => leaf(0.62, 0.24), (x) => ({ at: [x * 0.06, 0.24, 0], rot: [0.1, x * HALF, -x * 0.5] }));
      s.add('petal', lathe([[0.07, 0], [0.21, 0.14], [0.2, 0.3], [0.09, 0.48], [0, 0.58]], 24, 20), { at: [0, 0.96, 0] });
      s.around('leaf', 5, 0.12, () => [leaf(0.32, 0.16), { rot: [0.22, 0, 0] }], { y: 0.94 });
      s.add('petal', leaf(0.5, 0.24), { at: [0, 1.05, -0.16], rot: [-0.32, Math.PI, 0] });
      s.add('glow', ball(0.06, 10, 8), { at: [0, 1.36, -0.13] });
    },
    q(s) {
      // Open blossom.
      mound(s, 0.48, 5);
      s.add('leaf', lathe([[0.3, 0], [0.14, 0.24], [0.1, 0.7], [0.16, 0.96]], 20, 16), { at: [0, 0.1, 0] });
      s.around('leaf', 6, 0.12, () => [leaf(0.52, 0.2), { rot: [-0.6, Math.PI, 0] }], { y: 0.22 });
      s.around('petal', 8, 0.08, () => [leaf(0.46, 0.3), { rot: [0.92, 0, 0] }], { y: 1.06 });
      s.around('petal', 7, 0.06, () => [leaf(0.42, 0.26), { rot: [0.55, 0, 0] }], { y: 1.12, start: 0.3 });
      s.around('petal', 5, 0.04, () => [leaf(0.36, 0.2), { rot: [0.22, 0, 0] }], { y: 1.18 });
      s.add('glow', ball(0.1, 14, 10), { at: [0, 1.36, 0] });
      s.around('glow', 6, 0.12, () => [ball(0.024, 6, 5)], { y: 1.5 });
    },
    k(s) {
      // Treant: bark body, moss beard, crown of branches.
      mound(s, 0.5, 6);
      s.add('wood', bark([[0.42, 0], [0.27, 0.22], [0.24, 0.7], [0.3, 1.05], [0.2, 1.32], [0, 1.36]], 9), { at: [0, 0.08, 0] });
      s.around('wood', 5, 0.24, () => [taper([[0, 0.2, 0], [0, 0.08, 0.12], [0, 0, 0.24]], 0.08, 0.02, 10)], { y: 0.08 });
      s.mirror('wood', (x) => taper([[x * 0.24, 1.0, 0], [x * 0.44, 0.86, -0.06], [x * 0.4, 0.62, -0.2]], 0.07, 0.03));
      s.mirror('glow', () => ball(0.038, 10, 8), (x) => ({ at: [x * 0.095, 1.24, -0.245], scale: [1.3, 0.8, 0.6] }));
      s.add('wood', cone(0.05, 0.18, 7), { at: [0, 1.17, -0.3], rot: [-1.9, 0, 0] });
      s.add('moss', cone(0.17, 0.42, 9), { at: [0, 0.94, -0.21], rot: [Math.PI + 0.12, 0, 0], scale: [1, 1, 0.6] });
      antler(s, 1.36, 0, 1.05);
      s.around('leaf', 9, 0.2, (i) => [leaf(0.24 + (i % 2) * 0.08, 0.13), { rot: [0.35, 0, 0] }], { y: 1.36 });
      s.add('glow', ball(0.055, 10, 8), { at: [0, 1.62, 0] });
    },
  },
};
