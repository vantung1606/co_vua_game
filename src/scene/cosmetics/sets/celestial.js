import { ball, cone, cyl, dome, lathe, lit, outline, ring, slab, std, TAU } from '../kit.js';
import { MANE, horseBust } from './horse.js';

const HALF = Math.PI / 2;
const star = (r, inner = 0.42, points = 5) => outline(Array.from({ length: points * 2 }, (_, i) => {
  const a = (i / (points * 2)) * TAU;
  const k = i % 2 ? r * inner : r;
  return [Math.sin(a) * k, Math.cos(a) * k];
}));
const crescent = (r) => {
  const pts = [];
  for (let i = 0; i <= 22; i++) {
    const a = -2.35 + (i / 22) * 4.7;
    pts.push([Math.cos(a) * r, Math.sin(a) * r]);
  }
  for (let i = 22; i >= 0; i--) {
    const a = -2.02 + (i / 22) * 4.04;
    pts.push([Math.cos(a) * r * 0.79 + r * 0.32 - r * 0.25, Math.sin(a) * r * 0.8]);
  }
  return outline(pts.slice(0, -1));
};
/** Cloud foot under a brass horizon ring. */
function cloud(s, r) {
  s.add('stone', lathe([[0, 0], [r, 0], [r, 0.06], [r - 0.08, 0.1], [0, 0.1]], 36));
  s.around('stone', 9, r - 0.11, (i) => [ball(0.105 + (i % 3) * 0.018, 12, 8)], { y: 0.13 });
  s.add('stone', ball(0.24, 18, 10), { at: [0, 0.13, 0], scale: [1, 0.6, 1] });
  s.add('gold', ring(r - 0.01, 0.018, 44), { at: [0, 0.07, 0], rot: [HALF, 0, 0] });
}
const column = (s, top, r) => {
  s.add('stone', lathe([[r * 1.5, 0], [r, 0.12], [r * 0.82, top * 0.55], [r * 0.95, top - 0.1], [r * 1.5, top]], 28, 20), { at: [0, 0.22, 0] });
  s.add('gold', ring(r * 1.02, 0.02, 28), { at: [0, 0.22 + top * 0.5, 0], rot: [HALF, 0, 0] });
};

/** Sun, moon and planets carried on cloud: circles everywhere. */
export default {
  magic: { w: '#fef08a', b: '#a5b4fc' },
  shading: { groundShade: 0.62 },
  materials: (side) => ({
    stone: side === 'w' ? std('#f4efe2', 0.55) : std('#2f3570', 0.45, 0.15),
    gold: side === 'w' ? std('#e3b44c', 0.25, 0.95, { envMapIntensity: 1.3 }) : std('#c3cbe8', 0.25, 0.95, { envMapIntensity: 1.3 }),
    glow: side === 'w' ? lit('#fff0b0', '#ffc94d', 1.2) : lit('#cdd6ff', '#7d8dff', 1.5),
  }),
  pieces: {
    p(s) {
      // Ringed planet.
      cloud(s, 0.38);
      column(s, 0.34, 0.1);
      s.add('stone', ball(0.205, 28, 18), { at: [0, 0.76, 0] });
      s.add('gold', ring(0.3, 0.02, 40, 6), { at: [0, 0.76, 0], rot: [HALF - 0.38, 0.22, 0], scale: [1, 1, 0.6] });
      s.add('glow', ball(0.045, 10, 8), { at: [0.27, 0.86, -0.12] });
    },
    r(s) {
      // Observatory with an open slit and telescope.
      cloud(s, 0.46);
      s.add('stone', cyl(0.28, 0.32, 0.56, 28), { at: [0, 0.48, 0] });
      s.around('gold', 8, 0.305, () => [cyl(0.02, 0.022, 0.54, 8)], { y: 0.48 });
      s.add('gold', lathe([[0.28, 0], [0.34, 0.03], [0.34, 0.08], [0.28, 0.1]], 32), { at: [0, 0.75, 0] });
      s.add('stone', dome(0.3, 30, 12), { at: [0, 0.84, 0] });
      s.add('glow', ring(0.292, 0.035, 20, 6, 1.35), { at: [0, 0.84, 0], rot: [0, HALF, 0] });
      s.add('gold', cyl(0.055, 0.075, 0.42, 16), { at: [0, 1.06, -0.2], rot: [-0.72, 0, 0] }).add('glow', cyl(0.058, 0.058, 0.02, 16), { at: [0, 1.225, -0.345], rot: [-0.72, 0, 0] });
    },
    n(s) {
      // Pegasus.
      cloud(s, 0.46);
      s.add('stone', horseBust(), { at: [0, 0.16, 0], scale: 1.08 });
      MANE.forEach(([y, z], i) => s.add('gold', ball(0.075, 10, 8), { at: [0, 0.16 + y * 1.08, 0.02 + z * 1.08], scale: [0.7, 1.5, 1], rot: [-0.4 + i * 0.1, 0, 0] }));
      s.mirror('glow', () => ball(0.032, 10, 8), (x) => ({ at: [x * 0.125, 0.94, -0.215] }));
      const feather = (l, w) => slab(outline([[0, 0], [w, l * 0.3], [w * 0.7, l * 0.85], [0, l], [-w * 0.5, l * 0.5]], 18), 0.02, 0.008, 1);
      [[0.8, 0.3, 0.1], [0.72, 0.55, 0.095], [0.6, 0.8, 0.09], [0.46, 1.06, 0.08], [0.34, 1.34, 0.07]].forEach(([l, tilt, w], i) =>
        s.mirror(i % 2 ? 'gold' : 'stone', () => feather(l, w), (x) => ({ at: [x * 0.17, 0.56, 0.1 + i * 0.015], rot: [0.5, 0, -x * tilt * 0.75] })));
    },
    b(s) {
      // Crescent moon cradling a star.
      cloud(s, 0.43);
      column(s, 0.68, 0.1);
      s.add('gold', slab(crescent(0.29), 0.07, 0.02), { at: [0, 1.2, 0], rot: [0, 0, 0.62 + HALF] });
      s.add('glow', slab(star(0.11), 0.035, 0.01, 1), { at: [0.02, 1.27, 0] });
    },
    q(s) {
      // Star halo behind a veiled orb.
      cloud(s, 0.48);
      column(s, 0.92, 0.15);
      s.add('stone', ball(0.2, 28, 18), { at: [0, 1.32, 0] });
      s.add('gold', ring(0.34, 0.02, 48, 6), { at: [0, 1.34, 0.05] });
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * TAU;
        s.add('gold', slab(star(i % 2 ? 0.062 : 0.09), 0.02, 0.006, 1), { at: [Math.sin(a) * 0.34, 1.34 + Math.cos(a) * 0.34, 0.05] });
      }
      s.add('gold', slab(crescent(0.12), 0.03, 0.01), { at: [0, 1.4, -0.19], rot: [0, 0, HALF] });
      s.add('glow', ball(0.045, 12, 10), { at: [0, 1.85, 0.05] });
    },
    k(s) {
      // The sun.
      cloud(s, 0.5);
      column(s, 1.02, 0.17);
      s.add('gold', lathe([[0.16, 0], [0.3, 0.1], [0.26, 0.13], [0, 0.13]], 32), { at: [0, 1.2, 0] });
      s.add('glow', ball(0.22, 30, 20), { at: [0, 1.58, 0] });
      for (let i = 0; i < 14; i++) {
        const a = (i / 14) * TAU;
        const l = i % 2 ? 0.13 : 0.22;
        s.add('gold', cone(0.05, l, 4), { at: [Math.sin(a) * (0.25 + l / 2), 1.58 + Math.cos(a) * (0.25 + l / 2), 0], rot: [0, 0, -a], scale: [1, 1, 0.6], flat: true });
      }
      s.add('gold', ring(0.245, 0.028, 40, 8), { at: [0, 1.58, 0] });
    },
  },
};
