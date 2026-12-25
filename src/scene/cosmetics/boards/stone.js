import { ball, box, cone, cyl, gem, lathe, lit, outline, ring, rock, seeded, std, TAU, warp } from '../kit.js';
import { marble as marbleTex, masonry, mineral } from '../surfaces.js';
import { corners, DAIS, FRAME, FRAME_TOP, frame, HALF, plate, sides, squareShape, tiles } from './common.js';

const Q = TAU / 4;

export const marble = {
  coords: '#5d4a22',
  materials: () => ({
    light: std('#ffffff', 0.16, 0, { map: marbleTex('#f3f0ea', ['#e6e2da', '#ffffff', '#efe9de'], '#8d9099', 11), envMapIntensity: 0.55 }),
    dark: std('#ffffff', 0.14, 0, { map: marbleTex('#25272d', ['#3a3d46', '#15161a', '#2f3340'], '#d9d4c8', 23, [0.28, 0.28], 9), envMapIntensity: 0.6 }),
    stone: std('#ffffff', 0.34, 0, { map: marbleTex('#d9cfbd', ['#c8bba4', '#ebe4d6'], '#9b8a6c', 31, [0.12, 0.12], 7), envMapIntensity: 0.5 }),
    brass: std('#c9a04a', 0.28, 0.95),
  }),
  build(s) {
    // Brass sheet under the squares shows through the joints as an inlaid grid.
    s.add('brass', plate(squareShape(HALF + 0.12), -0.014, 0.08));
    tiles(s, { shape: () => squareShape(0.765), bevel: 0.012 });
    s.add('stone', frame(HALF + 0.1, FRAME, FRAME_TOP, 0.2, { r: 0.35 }));
    s.add('brass', frame(FRAME - 0.14, FRAME - 0.08, FRAME_TOP + 0.012, 0.05, { bevel: 0 }));
    [[7.36, -0.17, 0.16], [7.56, -0.32, 0.16], [7.76, -0.46, 0.15]].forEach(([h, top, t]) => s.add('stone', plate(squareShape(h, { r: 0.8 }), top, t, 0.025)));
    corners(6.92, (x, z) => {
      s.add('stone', lathe([[0.3, 0], [0.3, 0.07], [0.2, 0.13], [0.17, 0.42], [0.24, 0.5], [0.24, 0.56], [0, 0.56]], 24), { at: [x, FRAME_TOP, z] });
      s.add('brass', ring(0.19, 0.022, 24), { at: [x, 0.09, z], rot: [Q, 0, 0] }).add('brass', ball(0.15, 18, 12), { at: [x, 0.64, z] });
    });
  },
};

export const temple = {
  coords: '#5c3517',
  materials: () => ({
    light: std('#ffffff', 0.9, 0, { map: mineral('#e2c898', ['#cfae78', '#f2deb5', '#d9b987'], 5, [0.3, 0.3], 7000, 6, 'rgba(120,84,44,0.45)') }),
    dark: std('#ffffff', 0.88, 0, { map: mineral('#97623c', ['#7e4e2f', '#ab7348', '#86543a'], 6, [0.3, 0.3], 7000, 6, 'rgba(50,26,12,0.5)') }),
    stone: std('#ffffff', 0.92, 0, { map: masonry('#d8b985', '#9c7a4c', ['#c39f68', '#eed6a8'], 8, [0.5, 0.5]) }),
    joint: std('#6b4a2b', 0.95),
    gold: std('#d9a23c', 0.32, 0.85),
    lapis: std('#1f6f8e', 0.45),
  }),
  build(s) {
    const rnd = seeded(3);
    s.add('joint', plate(squareShape(HALF + 0.05), -0.035, 0.08));
    // Worn blocks: every corner is chipped by a different amount.
    tiles(s, {
      seed: 9,
      bevel: 0.022,
      shape: (r) => {
        const c = () => 0.03 + r() * 0.15;
        const [a, b, d, e] = [c(), c(), c(), c()];
        const h = 0.75;
        return outline([[-h + a, -h], [h - b, -h], [h, -h + b], [h, h - d], [h - d, h], [-h + e, h], [-h, h - e], [-h, -h + a]]);
      },
    });
    s.add('stone', frame(HALF + 0.02, FRAME, FRAME_TOP, 0.18, { bevel: 0.015 }));
    [[7.4, -0.2], [7.6, -0.34], [7.8, -0.47]].forEach(([h, top]) => s.add('stone', plate(squareShape(h, { cut: 0.55 }), top, 0.15, 0.012)));
    // Cartouche band on the first step riser.
    sides(23, 7.225, 6.6, (x, z, yaw, i) => {
      const at = [x, -0.13, z];
      if (i % 4 === 0) s.add('gold', ring(0.045, 0.014, 12, 5), { at, rot: [0, yaw, 0] });
      else if (i % 4 === 1) s.add('lapis', box(0.16, 0.05, 0.03), { at, rot: [0, yaw, 0] });
      else if (i % 4 === 2) s.add('gold', cone(0.05, 0.1, 3), { at, rot: [0, yaw, 0] });
      else s.add('gold', box(0.03, 0.11, 0.03), { at, rot: [0, yaw, 0] }).add('gold', box(0.1, 0.025, 0.03), { at, rot: [0, yaw, 0] });
    });
    corners(6.88, (x, z) => {
      s.add('stone', cyl(0.36, 0.42, 0.16, 4).rotateY(Q / 2), { at: [x, 0.02, z], flat: true });
      s.add('stone', cyl(0.17, 0.27, 0.72, 4).rotateY(Q / 2), { at: [x, 0.46, z], flat: true });
      s.add('gold', cone(0.175, 0.2, 4).rotateY(Q / 2), { at: [x, 0.92, z], flat: true });
      s.add('lapis', cyl(0.235, 0.245, 0.05, 4).rotateY(Q / 2), { at: [x, 0.3 + rnd() * 0.01, z], flat: true });
    });
  },
};

export const obsidian = {
  coords: '#ffb27a',
  materials: () => ({
    light: std('#ffffff', 0.5, 0.1, { map: mineral('#8d7a80', ['#a18c90', '#6f5f68', '#94858c'], 15, [0.3, 0.3], 6000, 9, 'rgba(40,22,26,0.6)') }),
    dark: std('#ffffff', 0.12, 0.25, { map: marbleTex('#141118', ['#221b29', '#0b090e'], '#6f4a62', 17, [0.28, 0.28], 6), envMapIntensity: 0.9 }),
    lava: lit('#5a1605', '#ff3d08', 1.15, { map: mineral('#ff9c45', ['#ff5a1a', '#ffd27a', '#c72a08'], 4, [0.4, 0.4], 600) }),
    stone: std('#3a3036', 0.72, 0.15),
    iron: std('#57494d', 0.42, 0.8),
  }),
  build(s) {
    s.add('lava', plate(squareShape(HALF + 0.14), -0.05, 0.05));
    // Shards: straight but uneven edges leave a molten seam of changing width.
    tiles(s, {
      seed: 21,
      bevel: 0.02,
      shape: (r) => {
        const j = () => 0.7 + r() * 0.07;
        return outline([[-j(), -j()], [0.1, -j()], [j(), -j()], [j(), 0.05], [j(), j()], [-0.12, j()], [-j(), j()], [-j(), -0.08]]);
      },
    });
    s.add('stone', frame(HALF + 0.12, FRAME, FRAME_TOP, 0.24, { bevel: 0.015 }));
    s.add('stone', plate(squareShape(7.0, { cut: 0.4 }), -0.25, 0.35));
    // Basalt columns of uneven height carry the slab.
    const rnd = seeded(12);
    sides(19, 7.34, 7.0, (x, z, yaw) => {
      const h = 0.3 + rnd() * 0.24;
      s.add('stone', cyl(0.38, 0.38, h, 6), { at: [x + (rnd() - 0.5) * 0.08, h / 2 - DAIS, z + (rnd() - 0.5) * 0.08], rot: [0, yaw + rnd(), 0], flat: true });
    });
    sides(13, 7.06, 6.3, (x, z, yaw, i) => s.add('iron', cone(0.05, i % 2 ? 0.2 : 0.32, 4), { at: [x, i % 2 ? 0.05 : 0.1, z], rot: [0, yaw, 0], flat: true }));
    corners(6.94, (x, z, i, [sx, sz]) => {
      s.add('iron', cone(0.17, 0.86, 5), { at: [x, 0.36, z], rot: [sz * 0.12, i, -sx * 0.12], flat: true });
      s.add('iron', cone(0.09, 0.44, 4), { at: [x - sx * 0.2, 0.16, z], rot: [0, 0, sx * 0.3], flat: true }).add('iron', cone(0.09, 0.44, 4), { at: [x, 0.16, z - sz * 0.2], rot: [-sz * 0.3, 0, 0], flat: true });
      s.add('lava', gem(0.075), { at: [x, 0.02, z + 0.2] });
    });
  },
  animate: (m, t) => { m.lava.emissiveIntensity = 1.1 + Math.sin(t * 1.3) * 0.25 + Math.sin(t * 3.1) * 0.12; },
};

export const forest = {
  coords: '#f5f1c9',
  materials: () => ({
    light: std('#ffffff', 0.3, 0, { map: marbleTex('#d8e8c4', ['#c1dba6', '#ecf5dd', '#b3d39c'], '#7ea36c', 41, [0.3, 0.3], 8), envMapIntensity: 0.5 }),
    dark: std('#ffffff', 0.24, 0, { map: marbleTex('#1c6846', ['#2a8259', '#0f4a30', '#227a50'], '#8fd3a6', 43, [0.3, 0.3], 8), envMapIntensity: 0.6 }),
    moss: std('#ffffff', 1, 0, { map: mineral('#5c7d38', ['#7a9a46', '#445f2b', '#90ab55'], 7, [0.5, 0.5], 9000) }),
    stone: std('#ffffff', 0.92, 0, { map: mineral('#6f756a', ['#59604f', '#868b7c', '#5f7048'], 9, [0.4, 0.4], 6000, 5) }),
    root: std('#6d5238', 0.92),
    cap: std('#d9653b', 0.6),
    bloom: std('#fbf3d0', 0.7),
  }),
  build(s) {
    const rnd = seeded(8);
    s.add('moss', plate(squareShape(HALF + 0.06), -0.022, 0.08));
    tiles(s, { seed: 14, bevel: 0.03, shape: (r) => squareShape(0.715, { r: 0.12 + r() * 0.12 }) });
    s.add('stone', frame(HALF + 0.04, FRAME, FRAME_TOP, 0.24, { bevel: 0.03, r: 0.5 }));
    // Boulders stacked as the retaining wall, moss spilling over them.
    sides(13, 7.28, 6.6, (x, z) => {
      const r = 0.34 + rnd() * 0.13;
      s.add('stone', rock(r, 1), { at: [x, -0.42 + rnd() * 0.06, z], rot: [rnd() * 6, rnd() * 6, 0], scale: [1.15, 0.72, 1] });
      if (rnd() > 0.35) s.add('moss', ball(r * 0.75, 9, 6), { at: [x + (rnd() - 0.5) * 0.3, -0.19, z], scale: [1.4, 0.3, 1.1] });
    });
    corners(7.05, (x, z, i, [sx, sz]) => {
      // Roots grip each corner of the slab.
      [[0, 1], [1, 0], [0.75, 0.75]].forEach(([a, b], k) => {
        const len = k === 2 ? 0.7 : 1.7;
        const bend = warp(cyl(0.05, 0.19, len, 8, false).translate(0, len / 2, 0), (v) => { v.x += Math.sin(v.y * 3.3 + i + k) * 0.09; v.z += v.y * v.y * 0.05; });
        s.add('root', bend.rotateX(Q * 0.98), { at: [x, -0.02, z], rot: [0, Math.atan2(-sx * a, -sz * b), 0] });
      });
      s.add('root', ball(0.27, 12, 9), { at: [x, -0.02, z], scale: [1, 0.72, 1] });
      const m = [x + sx * 0.12, z + sz * 0.1];
      [[0, 0, 0.36, 0.16], [0.2, -0.12, 0.22, 0.1]].forEach(([dx, dz, h, r]) => {
        s.add('bloom', cyl(r * 0.28, r * 0.4, h, 8), { at: [m[0] + dx * sx, h / 2, m[1] + dz * sz] });
        s.add('cap', ball(r, 14, 9), { at: [m[0] + dx * sx, h, m[1] + dz * sz], scale: [1, 0.68, 1] });
      });
    });
    sides(6, 6.98, 5.2, (x, z) => {
      const a = rnd() * 6;
      if (rnd() > 0.4) s.add('bloom', ball(0.045, 7, 5), { at: [x + Math.sin(a) * 0.1, 0, z + Math.cos(a) * 0.1] });
      s.add('moss', ball(0.13 + rnd() * 0.08, 9, 6), { at: [x, FRAME_TOP, z], scale: [1.5, 0.28, 0.9] });
    });
  },
};
