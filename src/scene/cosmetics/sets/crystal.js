import { cone, cyl, gem, glass, lathe, lit, ring, std } from '../kit.js';
import { horseBust } from './horse.js';

const flat = true;
/** One hexagonal quartz point, base at y = 0. */
const shard = (s, r, h, opts = {}, tip = 0.32, sides = 6) => {
  s.add('body', cyl(r, r * 0.82, h * (1 - tip), sides).translate(0, (h * (1 - tip)) / 2, 0), { ...opts, flat });
  s.add('body', cone(r, h * tip, sides).translate(0, h * (1 - tip / 2), 0), { ...opts, flat });
};
const base = (s, r) => {
  s.add('body', lathe([[0, 0], [r, 0], [r, 0.08], [r - 0.1, 0.2], [0, 0.2]], 8), { flat });
  s.add('trim', ring(r - 0.05, 0.02, 8, 4), { at: [0, 0.14, 0], rot: [Math.PI / 2, 0, Math.PI / 8] });
};
const collar = (s, n, y, radius, r, h, lean) =>
  s.around('body', n, radius, (i) => [cone(r, h * (i % 2 ? 0.75 : 1), 5).translate(0, h * 0.35, 0), { rot: [lean, 0, 0], flat }], { y });

/** Cut quartz: straight facets, clustered points, a lit core inside each body. */
export default {
  magic: { w: '#a5f3fc', b: '#c4b5fd' },
  shading: { groundShade: 0.7 },
  materials: (side) => ({
    body: side === 'w' ? glass('#a4d9f3', 0.8, { emissive: '#6db6d6', emissiveIntensity: 0.14 }) : glass('#6a3fb0', 0.84, { emissive: '#3c1786', emissiveIntensity: 0.35 }),
    core: side === 'w' ? lit('#ffffff', '#c9f2ff', 0.9) : lit('#e9b8ff', '#b14cff', 1.5),
    trim: side === 'w' ? std('#dfe8ee', 0.2, 0.9) : std('#8b6bc4', 0.25, 0.85),
  }),
  pieces: {
    p(s) {
      base(s, 0.38);
      shard(s, 0.17, 0.62, { at: [0, 0.16, 0] }, 0.2);
      s.add('body', gem(0.24), { at: [0, 0.92, 0], scale: [0.9, 1.15, 0.9], flat }).add('core', gem(0.09), { at: [0, 0.92, 0], flat });
      collar(s, 3, 0.2, 0.24, 0.07, 0.24, 0.35);
    },
    r(s) {
      base(s, 0.45);
      s.add('body', cyl(0.3, 0.34, 0.72, 4), { at: [0, 0.55, 0], rot: [0, Math.PI / 4, 0], flat });
      s.add('body', cyl(0.4, 0.3, 0.14, 4), { at: [0, 0.98, 0], rot: [0, Math.PI / 4, 0], flat });
      s.around('body', 4, 0.3, () => [cone(0.1, 0.32, 4).translate(0, 0.12, 0), { flat }], { y: 1.06, start: Math.PI / 4 });
      s.add('core', gem(0.14), { at: [0, 1.14, 0], flat });
    },
    n(s) {
      base(s, 0.45);
      s.add('body', horseBust({ faceted: true }), { at: [0, 0.17, 0.02], scale: 1.12, flat });
      [[1.18, 0.05, 0.3], [1.06, 0.17, 0.34], [0.88, 0.29, 0.34], [0.66, 0.37, 0.3]].forEach(([y, z, h], i) =>
        s.add('body', cone(0.07, h, 4), { at: [0, y, z + 0.06], rot: [0.7 + i * 0.22, 0, 0], flat }));
      s.mirror('core', () => gem(0.04), (x) => ({ at: [x * 0.13, 0.99, -0.22], flat }));
    },
    b(s) {
      base(s, 0.42);
      shard(s, 0.17, 1.34, { at: [0, 0.16, 0] }, 0.34);
      shard(s, 0.1, 0.8, { at: [0.15, 0.16, 0.06], rot: [0.08, 0.4, -0.16] }, 0.4);
      shard(s, 0.09, 0.64, { at: [-0.14, 0.16, -0.05], rot: [-0.1, 0.9, 0.2] }, 0.4);
      s.add('core', gem(0.09), { at: [0, 1.1, 0], scale: [0.8, 1.8, 0.8], flat });
    },
    q(s) {
      base(s, 0.47);
      s.add('body', lathe([[0.3, 0], [0.16, 0.5], [0.15, 0.78], [0.27, 1.02], [0, 1.02]], 7), { at: [0, 0.18, 0], flat });
      collar(s, 7, 1.18, 0.2, 0.075, 0.42, 0.34);
      s.add('body', gem(0.17), { at: [0, 1.58, 0], scale: [0.85, 1.3, 0.85], flat }).add('core', gem(0.075), { at: [0, 1.58, 0], flat });
      s.add('trim', ring(0.24, 0.022, 7, 4), { at: [0, 1.18, 0], rot: [Math.PI / 2, 0, 0] });
    },
    k(s) {
      base(s, 0.49);
      shard(s, 0.23, 1.92, { at: [0, 0.16, 0] }, 0.26);
      s.around('body', 6, 0.23, (i) => {
        const h = i % 2 ? 0.95 : 1.32;
        return [cyl(0.085, 0.07, h, 6).translate(0, h / 2, 0), { rot: [0.05, 0, 0], flat }];
      }, { y: 0.16 });
      s.around('body', 6, 0.265, (i) => [cone(0.085, 0.26, 6), { flat, at: [0, i % 2 ? 1.08 : 1.45, 0] }], { y: 0.16 });
      s.add('trim', ring(0.33, 0.03, 6, 4), { at: [0, 0.86, 0], rot: [Math.PI / 2, 0, 0] });
      s.add('core', gem(0.1), { at: [0, 1.62, 0], scale: [0.8, 1.6, 0.8], flat });
    },
  },
};
