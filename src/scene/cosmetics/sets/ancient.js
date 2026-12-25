import { ball, box, cone, cyl, dome, lathe, outline, ring, slab, std, taper } from '../kit.js';

const HALF = Math.PI / 2;
const flat = true;
const quarter = Math.PI / 4;
/** Four-sided tapering block, the module everything here is cut from. */
const block = (top, bottom, h) => cyl(top * Math.SQRT2, bottom * Math.SQRT2, h, 4).rotateY(quarter);

function plinth(s, r) {
  s.add('body', block(r * 0.86, r * 0.9, 0.1), { at: [0, 0.05, 0], flat });
  s.add('body', block(r * 0.72, r * 0.76, 0.1), { at: [0, 0.15, 0], flat });
  s.add('gold', block(r * 0.735, r * 0.735, 0.025), { at: [0, 0.205, 0], flat });
}
/** Incised glyph column on the front face. */
const glyphs = (s, y0, n, z, w = 0.1) => {
  for (let i = 0; i < n; i++) {
    const y = y0 + i * 0.12;
    if (i % 3 === 0) s.add('gold', ring(w * 0.35, 0.012, 12, 5), { at: [0, y, z] });
    else if (i % 3 === 1) s.add('gold', box(w, 0.022, 0.02), { at: [0, y - 0.02, z] }).add('gold', box(w * 0.6, 0.022, 0.02), { at: [0, y + 0.025, z] });
    else s.add('gold', cone(w * 0.4, 0.07, 3), { at: [0, y, z], rot: [0, Math.PI, 0] });
  }
};
const face = (s, y, z, r) => {
  s.add('body', ball(r, 18, 14), { at: [0, y, z], scale: [0.88, 1.12, 0.9] });
  s.mirror('ink', () => ball(r * 0.17, 8, 6), (x) => ({ at: [x * r * 0.36, y + r * 0.12, z - r * 0.8], scale: [1.7, 0.6, 0.6] }));
};
/** Mummiform body with crossed arms. */
const figure = (s, h, r) => {
  s.add('body', lathe([[r * 0.7, 0], [r * 0.85, h * 0.1], [r * 0.72, h * 0.35], [r * 0.95, h * 0.72], [r * 0.9, h * 0.9], [r * 0.4, h]], 24, 24), { at: [0, 0.2, 0], scale: [1, 1, 0.82] });
  s.mirror('body', (x) => taper([[x * r * 0.92, 0.2 + h * 0.76, 0], [x * r * 0.7, 0.2 + h * 0.6, -r * 0.65], [-x * r * 0.35, 0.2 + h * 0.76, -r * 0.8]], 0.06, 0.045));
};

/** Egypt in sandstone and basalt: straight cuts, few curves, gold inlay. */
export default {
  magic: { w: '#fcd34d', b: '#2dd4bf' },
  materials: (side) => ({
    body: side === 'w' ? std('#d9b680', 0.86) : std('#39454f', 0.6, 0.1),
    gold: std(side === 'w' ? '#b5792a' : '#d3a13f', 0.34, 0.8),
    blue: side === 'w' ? std('#1f7f9c', 0.4) : std('#127a6d', 0.4),
    ink: std('#15110d', 0.5),
  }),
  pieces: {
    p(s) {
      // Canopic jar: vessel, lid, head.
      plinth(s, 0.4);
      s.add('body', lathe([[0.15, 0], [0.22, 0.12], [0.25, 0.32], [0.2, 0.46], [0.14, 0.5]], 22, 20), { at: [0, 0.2, 0] });
      s.add('blue', ring(0.235, 0.022, 24), { at: [0, 0.58, 0], rot: [HALF, 0, 0] });
      face(s, 0.84, -0.01, 0.14);
      s.add('blue', dome(0.175, 18, 8), { at: [0, 0.84, 0.03], scale: [1, 1.05, 1] });
      s.mirror('blue', () => box(0.07, 0.22, 0.14), (x) => ({ at: [x * 0.145, 0.78, 0.0] }));
      glyphs(s, 0.36, 2, -0.24, 0.08);
    },
    r(s) {
      // Temple pylon: two battered towers over a gate.
      plinth(s, 0.5);
      s.mirror('body', () => block(0.115, 0.16, 0.92), (x) => ({ at: [x * 0.24, 0.66, 0], flat, scale: [1, 1, 1.5] }));
      s.mirror('body', () => box(0.29, 0.07, 0.42), (x) => ({ at: [x * 0.24, 1.14, 0] }));
      s.mirror('gold', () => box(0.25, 0.03, 0.38), (x) => ({ at: [x * 0.24, 1.195, 0] }));
      s.add('body', box(0.3, 0.16, 0.3), { at: [0, 0.76, 0] }).add('blue', box(0.24, 0.05, 0.32), { at: [0, 0.87, 0] });
      s.add('gold', ball(0.05, 12, 8), { at: [0, 0.77, -0.16], scale: [1, 1, 0.5] });
      s.mirror('gold', () => slab(outline([[0, 0], [0.13, 0.05], [0.13, 0.0], [0, -0.05]]), 0.015, 0), (x) => ({ at: [0, 0.77, -0.165], scale: [x, 1, 1] }));
      s.mirror('ink', () => box(0.05, 0.4, 0.02), (x) => ({ at: [x * 0.24, 0.66, -0.225], rot: [-0.05, 0, 0] }));
    },
    n(s) {
      // Anubis: jackal, tall ears, striped headcloth.
      plinth(s, 0.48);
      s.add('body', lathe([[0.2, 0], [0.24, 0.12], [0.2, 0.4], [0.15, 0.56]], 20, 14), { at: [0, 0.2, 0.05] });
      s.add('blue', ring(0.21, 0.045, 24), { at: [0, 0.5, 0.05], rot: [HALF, 0, 0] }).add('gold', ring(0.235, 0.02, 24), { at: [0, 0.44, 0.05], rot: [HALF, 0, 0] });
      s.add('ink', ball(0.17, 18, 14), { at: [0, 0.92, 0], scale: [0.95, 1, 1.15] });
      s.add('ink', cyl(0.05, 0.115, 0.4, 10), { at: [0, 0.88, -0.3], rot: [-HALF - 0.06, 0, 0] }).add('ink', ball(0.052, 10, 8), { at: [0, 0.875, -0.5] });
      s.mirror('ink', () => slab(outline([[-0.07, 0], [0.07, 0], [0.045, 0.3], [0, 0.46], [-0.05, 0.28]], 24), 0.03, 0.015), (x) => ({ at: [x * 0.095, 1.02, 0.05], rot: [0.08, x * 0.35, -x * 0.12] }));
      s.mirror('gold', () => ball(0.03, 8, 6), (x) => ({ at: [x * 0.135, 0.96, -0.12], scale: [0.6, 0.8, 1.7] }));
      for (let i = 0; i < 4; i++) s.add(i % 2 ? 'gold' : 'blue', cyl(0.2 - i * 0.004, 0.215, 0.09, 18, true), { at: [0, 0.86 - i * 0.09, 0.075], scale: [1, 1, 0.9] });
    },
    b(s) {
      // Obelisk with a gilded pyramidion.
      plinth(s, 0.45);
      s.add('body', block(0.19, 0.24, 0.16), { at: [0, 0.29, 0], flat });
      s.add('body', block(0.105, 0.165, 1.02), { at: [0, 0.88, 0], flat });
      s.add('gold', cone(0.15, 0.2, 4).rotateY(quarter), { at: [0, 1.49, 0], flat });
      glyphs(s, 0.52, 6, -0.155);
      s.mirror('ink', () => box(0.02, 0.76, 0.05), (x) => ({ at: [x * 0.14, 0.86, 0], rot: [0, 0, x * 0.055] }));
    },
    q(s) {
      plinth(s, 0.48);
      figure(s, 1.02, 0.24);
      s.add('gold', ring(0.17, 0.05, 24), { at: [0, 1.17, 0], rot: [HALF, 0, 0] }).add('blue', ring(0.2, 0.03, 24), { at: [0, 1.12, 0], rot: [HALF, 0, 0] });
      face(s, 1.36, -0.02, 0.135);
      // Nefertiti's flaring flat-topped crown.
      s.add('blue', cyl(0.25, 0.15, 0.4, 26), { at: [0, 1.6, 0.07], rot: [0.3, 0, 0] });
      s.add('gold', cyl(0.218, 0.2, 0.06, 26), { at: [0, 1.6, 0.07], rot: [0.3, 0, 0] });
      s.add('gold', taper([[0, 1.5, -0.12], [0, 1.58, -0.18], [0, 1.66, -0.13]], 0.025, 0.012));
    },
    k(s) {
      plinth(s, 0.5);
      figure(s, 1.08, 0.27);
      face(s, 1.43, -0.03, 0.145);
      // Striped nemes headcloth and the tall double crown.
      for (let i = 0; i < 6; i++) s.add(i % 2 ? 'blue' : 'gold', cyl(0.17 + i * 0.018, 0.188 + i * 0.018, 0.075, 20, true), { at: [0, 1.52 - i * 0.075, 0.055], scale: [1, 1, 0.78] });
      s.add('gold', dome(0.17, 20, 8), { at: [0, 1.555, 0.055], scale: [1, 0.7, 0.9] });
      s.add('body', lathe([[0.13, 0], [0.145, 0.14], [0.08, 0.32], [0.06, 0.36], [0.075, 0.41], [0, 0.46]], 20, 20), { at: [0, 1.62, 0.04] });
      s.add('gold', cyl(0.16, 0.14, 0.1, 20), { at: [0, 1.66, 0.04] });
      s.add('blue', cone(0.035, 0.18, 8), { at: [0, 1.23, -0.16], rot: [Math.PI, 0, 0] });
      s.add('gold', taper([[-0.1, 0.92, -0.25], [-0.16, 1.3, -0.27], [-0.2, 1.4, -0.27], [-0.13, 1.42, -0.27]], 0.022, 0.018));
      s.add('gold', cyl(0.016, 0.022, 0.5, 8), { at: [0.13, 1.14, -0.26], rot: [0, 0, -0.16] });
      s.add('gold', taper([[0, 1.62, -0.13], [0, 1.7, -0.19], [0, 1.77, -0.14]], 0.028, 0.012));
    },
  },
};
