import { ball, box, cone, cyl, lit, outline, ring, slab, std } from '../kit.js';

const HALF = Math.PI / 2;
const flat = true;
const plate = (r, h, sides = 8, topScale = 0.9) => cyl(r * topScale, r, h, sides).rotateY(Math.PI / sides);
const halo = (s, r, y, tube = 0.014, sides = 40) => s.add('neon', ring(r, tube, sides, 6), { at: [0, y, 0], rot: [HALF, 0, 0] });

function pad(s, r) {
  s.add('dark', plate(r, 0.09), { at: [0, 0.045, 0], flat });
  s.add('body', plate(r - 0.05, 0.08), { at: [0, 0.14, 0], flat });
  s.add('neon', plate(r - 0.03, 0.02, 8, 1), { at: [0, 0.1, 0], flat });
}
/** Emitter that the floating part hovers over. */
const emitter = (s, y = 0.2) => s.add('dark', cyl(0.1, 0.16, 0.08, 8), { at: [0, y, 0], flat }).add('neon', cyl(0.06, 0.06, 0.03, 16), { at: [0, y + 0.05, 0] });

/** Hard-surface hardware hovering over a landing pad. */
export default {
  magic: { w: '#67e8f9', b: '#fb7185' },
  shading: { groundShade: 0.7 },
  materials: (side) => ({
    body: side === 'w' ? std('#e4ebf0', 0.35, 0.35) : std('#262b3d', 0.35, 0.6),
    dark: side === 'w' ? std('#5b6b7a', 0.4, 0.7) : std('#0f1220', 0.45, 0.7),
    neon: side === 'w' ? lit('#9ff4ff', '#18c8e6', 2.4) : lit('#ff9dbb', '#ff1f6b', 2.4),
  }),
  pieces: {
    p(s) {
      // Drone with a visor.
      pad(s, 0.38);
      emitter(s);
      s.add('body', ball(0.23, 26, 18), { at: [0, 0.68, 0] });
      s.add('dark', ring(0.225, 0.035, 32, 6), { at: [0, 0.68, 0], rot: [HALF, 0, 0] });
      s.add('neon', box(0.24, 0.05, 0.08), { at: [0, 0.74, -0.19] });
      s.mirror('dark', () => cyl(0.075, 0.075, 0.05, 14), (x) => ({ at: [x * 0.25, 0.68, 0], rot: [0, 0, HALF] }));
      s.add('dark', cyl(0.012, 0.012, 0.16, 6), { at: [0.08, 0.95, 0.04] }).add('neon', ball(0.026, 8, 6), { at: [0.08, 1.04, 0.04] });
      halo(s, 0.17, 0.38);
    },
    r(s) {
      // Turret block with four batteries.
      pad(s, 0.47);
      s.add('body', plate(0.36, 0.62, 4, 0.86), { at: [0, 0.5, 0], flat });
      s.around('neon', 4, 0.265, () => [box(0.04, 0.42, 0.03)], { y: 0.5 });
      s.around('dark', 4, 0.33, () => [box(0.12, 0.66, 0.09)], { y: 0.5, start: Math.PI / 4 });
      s.add('dark', plate(0.42, 0.12, 4, 1.05), { at: [0, 0.88, 0], flat });
      s.around('body', 4, 0.35, () => [box(0.2, 0.24, 0.16)], { y: 1.04, start: Math.PI / 4 });
      s.around('neon', 4, 0.35, () => [box(0.14, 0.03, 0.1)], { y: 1.175, start: Math.PI / 4 });
      s.add('neon', cyl(0.1, 0.1, 0.12, 20), { at: [0, 0.98, 0] });
    },
    n(s) {
      // Mech horse assembled from plates.
      pad(s, 0.46);
      s.add('dark', cyl(0.17, 0.22, 0.2, 8), { at: [0, 0.28, 0.08], flat });
      [[0.44, 0.13, 0.34, 0.3], [0.6, 0.1, 0.3, 0.26], [0.76, 0.05, 0.27, 0.23], [0.92, -0.01, 0.25, 0.21]].forEach(([y, z, d, w]) => {
        s.add('body', box(w, 0.13, d), { at: [0, y, z], rot: [-0.24, 0, 0] });
        s.add('neon', box(w * 0.5, 0.03, d * 0.96), { at: [0, y + 0.08, z - 0.015], rot: [-0.24, 0, 0] });
      });
      const head = slab(outline([[-0.16, 0.0], [0.02, -0.1], [0.4, -0.18], [0.46, -0.08], [0.42, 0.05], [0.12, 0.2], [-0.12, 0.2]]), 0.17, 0.025, 1).rotateY(HALF);
      s.add('body', head, { at: [0, 1.06, -0.06], flat });
      s.add('dark', box(0.13, 0.09, 0.14), { at: [0, 0.92, -0.46] });
      s.mirror('neon', () => box(0.02, 0.05, 0.13), (x) => ({ at: [x * 0.12, 1.12, -0.2], rot: [-0.25, 0, 0] }));
      s.mirror('dark', () => cone(0.05, 0.26, 4), (x) => ({ at: [x * 0.09, 1.37, 0.04], rot: [0.25, 0, 0], flat }));
      [[1.24, 0.13], [1.06, 0.2], [0.88, 0.25], [0.7, 0.3]].forEach(([y, z]) => s.add('neon', slab(outline([[0, 0], [0.16, 0.08], [0.16, 0.13], [0, 0.11]]), 0.025, 0).rotateY(-HALF), { at: [0, y, z] }));
    },
    b(s) {
      // Relay mast: stacked discs and a split antenna.
      pad(s, 0.43);
      emitter(s);
      s.add('body', cone(0.24, 0.62, 6), { at: [0, 0.62, 0], flat });
      s.add('dark', cyl(0.035, 0.05, 0.7, 8), { at: [0, 1.0, 0] });
      [[0.86, 0.2], [1.02, 0.155], [1.17, 0.115]].forEach(([y, r]) => {
        s.add('body', cyl(r, r, 0.035, 24), { at: [0, y, 0] });
        halo(s, r + 0.005, y, 0.011);
      });
      s.mirror('body', () => slab(outline([[0.02, 0], [0.12, 0.08], [0.09, 0.3], [0.02, 0.4]]), 0.06, 0.012, 1), (x) => ({ at: [0, 1.26, 0], scale: [x, 1, 1], flat }));
      s.add('neon', box(0.018, 0.34, 0.04), { at: [0, 1.46, 0] });
    },
    q(s) {
      // Floating spindle inside tilted orbit rings.
      pad(s, 0.48);
      emitter(s);
      s.add('body', cone(0.27, 0.72, 8), { at: [0, 0.7, 0], rot: [Math.PI, 0, 0], flat }).add('body', cone(0.27, 0.3, 8), { at: [0, 1.21, 0], flat });
      s.add('dark', cyl(0.285, 0.285, 0.05, 8), { at: [0, 1.06, 0], flat });
      halo(s, 0.36, 0.78);
      s.add('neon', ring(0.4, 0.014, 48, 6), { at: [0, 1.02, 0], rot: [HALF - 0.35, 0.3, 0] });
      s.add('body', ball(0.13, 20, 14), { at: [0, 1.48, 0] }).add('neon', box(0.16, 0.035, 0.06), { at: [0, 1.5, -0.105] });
      s.around('dark', 6, 0.17, (i) => [box(0.035, i % 2 ? 0.16 : 0.26, 0.03), { rot: [0.3, 0, 0] }], { y: 1.66 });
      s.around('neon', 6, 0.205, (i) => [ball(0.024, 8, 6), { at: [0, i % 2 ? 0 : 0.05, 0] }], { y: 1.75 });
    },
    k(s) {
      // Reactor: caged core, power sigil above.
      pad(s, 0.5);
      s.add('body', plate(0.34, 0.26, 6, 0.8), { at: [0, 0.31, 0], flat });
      s.add('neon', cyl(0.13, 0.13, 0.74, 20), { at: [0, 0.82, 0] });
      s.around('body', 6, 0.225, () => [box(0.075, 0.8, 0.075)], { y: 0.82 });
      [0.6, 0.84, 1.08].forEach((y) => s.add('dark', ring(0.225, 0.03, 6, 6), { at: [0, y, 0], rot: [HALF, 0, 0], flat }));
      s.add('body', plate(0.36, 0.2, 6, 0.75), { at: [0, 1.31, 0], flat }).add('dark', plate(0.38, 0.05, 6, 1), { at: [0, 1.2, 0], flat });
      s.around('body', 6, 0.27, () => [slab(outline([[-0.06, 0], [0.06, 0], [0.03, 0.26], [-0.03, 0.26]]), 0.035, 0.008, 1), { rot: [0.14, 0, 0], flat }], { y: 1.38 });
      s.add('neon', ring(0.13, 0.026, 28, 8, Math.PI * 1.6), { at: [0, 1.76, 0], rot: [0, 0, HALF + Math.PI * 0.2] });
      s.add('neon', box(0.045, 0.2, 0.045), { at: [0, 1.88, 0] });
    },
  },
};
