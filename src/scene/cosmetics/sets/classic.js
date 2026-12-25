import { ball, box, cone, cyl, lathe, lit, ring, std } from '../kit.js';
import { EYE, MANE, horseBust } from './horse.js';

const foot = (r = 0.44) => [[0, 0], [r, 0], [r + 0.02, 0.05], [r, 0.11], [r - 0.07, 0.15], [r - 0.06, 0.19], [r - 0.13, 0.25]];

function stem(s, r, waist, top, collar) {
  s.add('body', lathe([...foot(r), [waist + 0.05, top * 0.42], [waist, top * 0.72], [waist + 0.01, top], [collar, top + 0.05], [collar, top + 0.09], [waist, top + 0.13]], 36));
  s.add('trim', ring(r - 0.06, 0.018, 40), { at: [0, 0.17, 0], rot: [Math.PI / 2, 0, 0] });
}

/** Staunton: smooth turned wood, readable at a glance. */
export default {
  magic: { w: '#fbd38d', b: '#f59e0b' },
  materials: (side) => ({
    body: side === 'w' ? std('#dcb67c', 0.42, 0, { envMapIntensity: 0.7 }) : std('#40261b', 0.36, 0, { envMapIntensity: 0.8 }),
    trim: std('#c79a45', 0.3, 0.85),
    eye: lit('#1a100a', '#000000', 0),
  }),
  pieces: {
    p(s) {
      stem(s, 0.38, 0.13, 0.56, 0.23);
      s.add('body', ball(0.2, 28, 20), { at: [0, 0.85, 0] });
    },
    r(s) {
      s.add('body', lathe([...foot(0.45), [0.25, 0.42], [0.22, 0.74], [0.3, 0.86], [0.33, 0.9], [0.33, 1.02], [0.22, 1.02], [0.22, 0.95], [0, 0.95]], 36));
      s.add('trim', ring(0.39, 0.018, 40), { at: [0, 0.17, 0], rot: [Math.PI / 2, 0, 0] });
      s.around('body', 6, 0.275, () => [box(0.17, 0.15, 0.11)], { y: 1.08 });
    },
    n(s) {
      s.add('body', lathe([...foot(0.45), [0.3, 0.3], [0, 0.3]], 36));
      s.add('trim', ring(0.39, 0.018, 40), { at: [0, 0.17, 0], rot: [Math.PI / 2, 0, 0] });
      s.add('body', horseBust(), { at: [0, 0.27, 0.02], scale: 1.08 });
      MANE.forEach(([y, z], i) => s.add('body', ball(0.075, 10, 8), { at: [0, 0.27 + y * 1.08, 0.03 + z * 1.08], scale: [0.75, 1.35, 1], rot: [-0.5 + i * 0.1, 0, 0] }));
      s.mirror('eye', () => ball(0.03, 10, 8), (x) => ({ at: [x * 0.125, 0.27 + EYE[1] * 1.08, EYE[2] * 1.08] }));
      s.mirror('body', () => cone(0.05, 0.16, 8), (x) => ({ at: [x * 0.075, 1.4, -0.14], rot: [0.12, 0, -x * 0.12] }));
    },
    b(s) {
      stem(s, 0.42, 0.13, 0.8, 0.25);
      s.add('body', lathe([[0.1, 0], [0.2, 0.08], [0.22, 0.17], [0.17, 0.32], [0.06, 0.44], [0, 0.46]], 28, 24), { at: [0, 0.92, 0] });
      s.add('body', ball(0.055, 14, 10), { at: [0, 1.42, 0] });
      s.add('eye', box(0.035, 0.26, 0.2), { at: [0.09, 1.2, -0.12], rot: [0.35, 0, -0.62] });
    },
    q(s) {
      stem(s, 0.47, 0.15, 1.06, 0.28);
      s.add('body', lathe([[0.13, 0], [0.17, 0.14], [0.29, 0.32], [0.3, 0.35], [0.22, 0.34], [0, 0.4]], 36), { at: [0, 1.17, 0] });
      s.around('body', 9, 0.275, () => [ball(0.05, 12, 8)], { y: 1.53 });
      s.add('trim', ball(0.075, 16, 12), { at: [0, 1.63, 0] });
    },
    k(s) {
      stem(s, 0.48, 0.16, 1.16, 0.3);
      s.add('body', lathe([[0.14, 0], [0.19, 0.16], [0.28, 0.34], [0.27, 0.38], [0.1, 0.45], [0, 0.46]], 36), { at: [0, 1.27, 0] });
      s.add('trim', cyl(0.045, 0.06, 0.08, 12), { at: [0, 1.75, 0] });
      s.add('trim', box(0.075, 0.28, 0.065), { at: [0, 1.91, 0] }).add('trim', box(0.23, 0.075, 0.065), { at: [0, 1.94, 0] });
    },
  },
};
