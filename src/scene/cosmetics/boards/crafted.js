import * as THREE from 'three';
import { ball, box, cone, cyl, dome, gem, glass, lathe, lit, outline, ring, seeded, slab, std, TAU, warp } from '../kit.js';
import { circuit, frost, marble, mineral, starlit, timber } from '../surfaces.js';
import { corners, DAIS, FRAME, FRAME_TOP, frame, HALF, plate, sides, squareShape, tiles } from './common.js';

const Q = TAU / 4;

export const wood = {
  coords: '#f0d9a6',
  materials: () => ({
    light: std('#ffffff', 0.5, 0, { map: timber('#d2a566', '#9a6a35', '#ebc78d', 51), envMapIntensity: 0.4 }),
    dark: std('#ffffff', 0.46, 0, { map: timber('#6b3f22', '#3b2010', '#8c5832', 52), envMapIntensity: 0.4 }),
    oak: std('#ffffff', 0.62, 0, { map: timber('#8a5a33', '#54331a', '#a8754a', 53, [0.16, 0.16]), envMapIntensity: 0.35 }),
    bark: std('#ffffff', 0.98, 0, { map: mineral('#4e3a29', ['#33241a', '#665040', '#5a6136'], 54, [0.6, 0.2], 9000, 26, 'rgba(18,10,5,0.75)') }),
    iron: std('#3f3b38', 0.45, 0.85),
  }),
  build(s) {
    s.add('iron', plate(squareShape(HALF + 0.04), -0.03, 0.06));
    tiles(s, { seed: 3, bevel: 0.016, turn: true, shape: () => squareShape(0.768) });
    s.add('oak', frame(HALF + 0.02, FRAME, FRAME_TOP, 0.2, { bevel: 0.035 }));
    // The trunk section below keeps its live edge and bark.
    const trunk = plate(squareShape(7.42, { r: 1.7 }), -0.2, DAIS - 0.2, 0.05);
    s.add('bark', warp(trunk, (v) => {
      const a = Math.atan2(v.x, v.z);
      const k = 1 + 0.012 * Math.sin(a * 23) + 0.01 * Math.sin(a * 41 + 1);
      v.x *= k;
      v.z *= k;
    }));
    sides(27, 7.36, 5.9, (x, z, yaw, i) => s.add('bark', cyl(0.13 + (i % 3) * 0.03, 0.2 + (i % 4) * 0.03, DAIS - 0.22, 6), { at: [x, -0.41, z], rot: [0, yaw + i, 0] }));
    corners(6.83, (x, z, i, [sx, sz]) => {
      s.add('iron', box(0.86, 0.05, 0.2), { at: [x - sx * 0.12, FRAME_TOP + 0.015, z + sz * 0.27] }).add('iron', box(0.2, 0.05, 0.86), { at: [x + sx * 0.27, FRAME_TOP + 0.015, z - sz * 0.12] });
      [[0.27, 0.27], [-0.42, 0.27], [0.27, -0.42]].forEach(([a, b]) => s.add('iron', dome(0.075, 12, 6), { at: [x + sx * a, FRAME_TOP + 0.03, z + sz * b] }));
    });
  },
};

export const crystal = {
  coords: '#ffffff',
  materials: () => ({
    light: glass('#dcedf7', 1, { transparent: false, roughness: 0.22, emissive: '#bfe2f2', emissiveIntensity: 0.12, envMapIntensity: 0.7 }),
    dark: glass('#6b4fb8', 1, { transparent: false, roughness: 0.16, emissive: '#3b1f8c', emissiveIntensity: 0.3, envMapIntensity: 0.8 }),
    silver: std('#d5dde6', 0.2, 0.95, { envMapIntensity: 1.1 }),
    spike: glass('#a98be6', 0.86, { emissive: '#5a37b0', emissiveIntensity: 0.35 }),
    pale: glass('#cfeaf7', 0.84, { emissive: '#7fb9d6', emissiveIntensity: 0.2 }),
    under: std('#4a5674', 0.4, 0.6),
  }),
  build(s) {
    const rnd = seeded(19);
    s.add('under', plate(squareShape(HALF + 0.1), -0.14, 0.12));
    // Cut like gemstones: wide facets, clipped corners.
    tiles(s, { bevel: 0.055, height: 0.13, shape: () => squareShape(0.715, { cut: 0.17 }) });
    for (let i = 1; i < 8; i++) for (let j = 1; j < 8; j++) s.add('silver', gem(0.09), { at: [(i - 4) * 1.6, -0.075, (j - 4) * 1.6], rot: [0, Q / 2, 0], flat: true });
    s.add('silver', frame(HALF + 0.03, 6.52, -0.01, 0.12, { bevel: 0.02 }));
    s.add('under', frame(6.5, FRAME, FRAME_TOP, 0.16, { bevel: 0.02, cut: 0.7 }));
    s.add('silver', plate(squareShape(7.1, { cut: 0.7 }), -0.2, 0.08, 0.02));
    sides(21, 7.16, 6.5, (x, z, yaw, i) => {
      const h = 0.34 + rnd() * 0.32;
      s.add(i % 3 ? 'spike' : 'pale', cone(0.12 + rnd() * 0.09, h, 5).translate(0, h / 2, 0), { at: [x, -DAIS, z], rot: [(rnd() - 0.2) * 0.7 * Math.cos(yaw), rnd() * 3, -(rnd() - 0.2) * 0.7 * Math.sin(yaw)], flat: true });
    });
    corners(6.82, (x, z, k, [sx, sz]) => {
      [[0, 0, 0.17, 0.78, 0], [0.2, -0.06, 0.11, 0.48, 0.3], [-0.06, 0.2, 0.11, 0.42, -0.3]].forEach(([dx, dz, r, h, lean], i) =>
        s.add(i ? 'pale' : 'spike', lathe([[r * 0.85, 0], [r, h * 0.66], [0, h]], 6), { at: [x + dx * sx, FRAME_TOP - 0.03, z + dz * sz], rot: [lean * sz * 0.5, k, -Math.abs(lean) * sx * 0.5], flat: true }));
    });
  },
};

export const golden = {
  coords: '#5a3608',
  materials: () => ({
    light: std('#ffffff', 0.22, 0, { map: marble('#fbf2dc', ['#f0e2c0', '#ffffff'], '#d9bd84', 61, [0.28, 0.28], 5), envMapIntensity: 0.5 }),
    dark: std('#ffffff', 0.26, 0, { map: marble('#7c2323', ['#932f2c', '#5e1719'], '#c98a5a', 62, [0.28, 0.28], 5), envMapIntensity: 0.55 }),
    gold: std('#eca53a', 0.3, 0.92, { envMapIntensity: 0.95 }),
    deep: std('#8c5a1d', 0.4, 0.9),
    jewel: lit('#c3192f', '#8a0a1c', 0.7, { roughness: 0.1 }),
  }),
  build(s) {
    s.add('gold', plate(squareShape(HALF + 0.12), -0.01, 0.08));
    // Octagonal enamel squares leave gold lozenges at every crossing.
    tiles(s, { bevel: 0.015, shape: () => squareShape(0.735, { cut: 0.24 }) });
    s.add('gold', frame(HALF + 0.08, FRAME, FRAME_TOP, 0.16, { bevel: 0.03 }));
    s.add('deep', plate(squareShape(7.02), -0.17, 0.3));
    s.add('gold', plate(squareShape(7.46, { r: 0.3 }), -0.47, 0.13, 0.04));
    // Beaded cornice over an arcade of small columns.
    sides(47, 7.13, 7.0, (x, z) => s.add('gold', ball(0.075, 8, 6), { at: [x, -0.14, z] }));
    sides(22, 7.14, 6.8, (x, z) => s.add('gold', cyl(0.06, 0.07, 0.28, 8), { at: [x, -0.33, z] }));
    corners(6.96, (x, z, i, [sx, sz]) => {
      const yaw = Math.atan2(sx, sz);
      // Lion-paw foot and a jewelled finial.
      s.add('gold', ball(0.32, 16, 12), { at: [x + sx * 0.2, -0.44, z + sz * 0.2], scale: [1, 0.6, 1] });
      [-0.5, 0, 0.5].forEach((d) => s.add('gold', ball(0.12, 10, 8), { at: [x + sx * 0.2 + Math.sin(yaw + d) * 0.3, -0.52, z + sz * 0.2 + Math.cos(yaw + d) * 0.3] }));
      s.add('gold', lathe([[0.27, 0], [0.27, 0.06], [0.12, 0.14], [0.1, 0.24], [0.22, 0.36], [0.24, 0.42], [0, 0.42]], 20), { at: [x, FRAME_TOP, z] });
      s.add('jewel', ball(0.15, 18, 12), { at: [x, 0.46, z] });
    });
    sides(1, 6.81, 0, (x, z, yaw) => s.add('jewel', gem(0.09), { at: [x, FRAME_TOP, z], rot: [0, yaw, 0], scale: [1.6, 0.6, 1], flat: true }));
  },
};

export const ice = {
  coords: '#1c5a82',
  materials: () => ({
    light: std('#ffffff', 0.14, 0, { map: frost('#e3f3fa', ['#ffffff', '#c6e4f1'], 71), envMapIntensity: 0.6 }),
    dark: std('#ffffff', 0.1, 0, { map: frost('#3f86ae', ['#2a6a94', '#69abc9', '#1f5a84'], 72), envMapIntensity: 0.65 }),
    deep: lit('#2f88b8', '#1a6fa3', 0.5),
    snow: std('#f6fbfe', 0.95),
    icicle: glass('#cdeaf6', 0.82, { roughness: 0.18, emissive: '#7fc0de', emissiveIntensity: 0.2 }),
  }),
  build(s) {
    const rnd = seeded(27);
    s.add('deep', plate(squareShape(HALF + 0.1), -0.05, 0.08));
    // One sheet cracked into squares: neighbours share slightly crooked edges.
    const jitter = seeded(77);
    const node = Array.from({ length: 81 }, () => [(jitter() - 0.5) * 0.12, (jitter() - 0.5) * 0.12]);
    const at = (f, r) => (f % 8 === 0 || r % 8 === 0 ? [0, 0] : node[r * 9 + f]);
    let n = 0;
    tiles(s, {
      bevel: 0.012,
      shape: () => {
        const rank = Math.floor(n / 8);
        const file = n % 8;
        n++;
        // `plate` lays +Y of the outline toward -Z, the direction ranks grow in.
        const p = (df, dr) => {
          const [ox, oy] = at(file + df, rank + dr);
          return [(df - 0.5) * 1.53 + ox, (dr - 0.5) * 1.53 + oy];
        };
        return outline([p(0, 0), p(1, 0), p(1, 1), p(0, 1)]);
      },
    });
    s.add('snow', frame(HALF + 0.03, FRAME, FRAME_TOP, 0.12, { bevel: 0.03, r: 0.6 }));
    s.add('deep', plate(squareShape(7.0, { r: 0.6 }), -0.16, DAIS - 0.16));
    // Drifts soften the rim, icicles hang under it.
    sides(15, 7.12, 6.5, (x, z) => s.add('snow', ball(0.3 + rnd() * 0.14, 10, 7), { at: [x, -0.1, z], scale: [1.4, 0.36, 0.8 + rnd() * 0.2] }));
    sides(33, 7.2, 6.9, (x, z) => {
      const h = 0.18 + rnd() * 0.32;
      s.add('icicle', cone(0.05 + rnd() * 0.04, h, 6).rotateX(Math.PI).translate(0, -h / 2, 0), { at: [x + (rnd() - 0.5) * 0.1, -0.12, z + (rnd() - 0.5) * 0.08], flat: true });
    });
    corners(6.88, (x, z, i, [sx, sz]) => {
      s.add('snow', ball(0.42, 14, 9), { at: [x, -0.08, z], scale: [1, 0.5, 1] });
      [[0, 0, 0.15, 0.82, 0], [0.18, 0, 0.1, 0.5, 0.3], [0, 0.18, 0.1, 0.44, 0.3]].forEach(([a, b, r, h, lean]) =>
        s.add('icicle', cone(r, h, 5).translate(0, h / 2, 0), { at: [x + sx * a, 0, z + sz * b], rot: [lean * sz * (b ? 1 : 0), i, -lean * sx * (a ? 1 : 0)], flat: true }));
    });
  },
};

export const cyber = {
  coords: '#8feaf7',
  materials: () => ({
    light: std('#ffffff', 0.35, 0.3, { map: circuit('#7fc4d2', '#eafcff', 81), envMapIntensity: 0.5 }),
    dark: std('#ffffff', 0.35, 0.4, { map: circuit('#141a2b', '#3ab6cf', 82), envMapIntensity: 0.6 }),
    grid: lit('#58e4f6', '#14c3df', 1.8),
    hot: lit('#ff7eb0', '#ff2f7d', 1.8),
    shell: std('#1d2436', 0.4, 0.75),
    metal: std('#7d8ba0', 0.35, 0.85),
  }),
  build(s) {
    s.add('grid', plate(squareShape(HALF + 0.06), -0.05, 0.03));
    tiles(s, { bevel: 0.02, height: 0.1, shape: () => squareShape(0.755, { cut: 0.09 }) });
    s.add('shell', frame(HALF + 0.05, FRAME + 0.25, FRAME_TOP, 0.14, { bevel: 0.03, cut: 1.3 }));
    s.add('grid', frame(FRAME + 0.06, FRAME + 0.1, FRAME_TOP + 0.012, 0.05, { bevel: 0, cut: 1.2, innerCut: 1.16 }));
    // Magnetic gap: the deck hovers over its landing pad.
    s.add('shell', plate(squareShape(6.5, { cut: 1.4 }), -0.18, 0.06));
    s.add('hot', plate(squareShape(6.55, { cut: 1.4 }), -0.235, 0.03));
    s.add('metal', plate(squareShape(7.5, { cut: 2 }), -0.47, 0.13, 0.03));
    sides(5, 6.6, 4.6, (x, z, yaw) => s.add('metal', cyl(0.13, 0.22, 0.14, 8), { at: [x, -0.41, z], flat: true }).add('grid', cyl(0.09, 0.09, 0.03, 16), { at: [x, -0.33, z], rot: [0, yaw, 0] }));
    corners(6.72, (x, z, i, [sx, sz]) => {
      const yaw = Math.atan2(sx, sz);
      s.add('metal', slab(outline([[-0.3, 0], [0.3, 0], [0.16, 0.5], [-0.16, 0.5]]), 0.1, 0.02, 1), { at: [x, FRAME_TOP, z], rot: [0, yaw, 0], flat: true });
      s.add(sz > 0 ? 'grid' : 'hot', box(0.07, 0.36, 0.2), { at: [x, 0.2, z], rot: [0, yaw, 0] });
    });
  },
  animate: (m, t) => { m.grid.emissiveIntensity = 1.5 + Math.sin(t * 2) * 0.5; },
};

export const celestial = {
  round: true,
  coords: '#ffe9ad',
  materials: () => ({
    light: std('#ffffff', 0.35, 0, { map: marble('#f3ead2', ['#e6d8b4', '#fffaf0'], '#cfae62', 91, [0.28, 0.28], 6), envMapIntensity: 0.5 }),
    dark: std('#ffffff', 0.3, 0.1, { map: starlit('#262c63', '#e8e3ff', 92), envMapIntensity: 0.5 }),
    night: std('#ffffff', 0.45, 0.1, { map: starlit('#1d2352', '#cfd4ff', 93, [0.16, 0.16]), envMapIntensity: 0.4 }),
    gold: std('#d9b254', 0.26, 0.95, { envMapIntensity: 1.15 }),
    glow: lit('#fff0bd', '#ffd36b', 1.3),
  }),
  build(s) {
    s.add('gold', plate(squareShape(HALF + 0.1), -0.02, 0.08));
    tiles(s, { bevel: 0.015, shape: () => squareShape(0.77, { r: 0.05 }) });
    const disc = (r) => new THREE.Shape().absarc(0, 0, r, 0, TAU);
    const floor = disc(10.15);
    floor.holes.push(new THREE.Path(squareShape(HALF + 0.08).getPoints().reverse()));
    s.add('night', plate(floor, FRAME_TOP, 0.14, 0.02));
    s.add('gold', ring(10.15, 0.075, 96, 8), { at: [0, FRAME_TOP - 0.05, 0], rot: [Q, 0, 0] });
    s.add('gold', ring(9.98, 0.02, 96, 5), { at: [0, FRAME_TOP, 0], rot: [Q, 0, 0] });
    s.add('night', lathe([[0, -DAIS], [6.6, -DAIS], [7.6, -0.42], [9.6, -0.2], [10.1, -0.17]], 72));
    // The four segments beside the board carry sun, moon and two stars.
    sides(1, 8.35, 0, (x, z, yaw, i) => {
      s.add('gold', ring(0.62, 0.03, 36, 6), { at: [x, FRAME_TOP, z], rot: [Q, 0, 0] });
      s.add('glow', cyl(i % 2 ? 0.24 : 0.34, i % 2 ? 0.24 : 0.34, 0.03, 28), { at: [x, FRAME_TOP, z] });
      const rays = i % 2 ? 5 : 12;
      for (let k = 0; k < rays; k++) {
        const a = (k / rays) * TAU + yaw;
        s.add('gold', cone(0.055, i % 2 ? 0.34 : 0.2, 3), { at: [x + Math.sin(a) * 0.45, FRAME_TOP + 0.005, z + Math.cos(a) * 0.45], rot: [Q, 0, -a], scale: [1, 1, 0.3] });
      }
    });
    for (let i = 0; i < 48; i++) {
      const a = (i / 48) * TAU;
      s.add('gold', box(i % 4 ? 0.025 : 0.05, 0.02, i % 4 ? 0.12 : 0.26), { at: [Math.sin(a) * 9.75, FRAME_TOP + 0.004, Math.cos(a) * 9.75], rot: [0, a, 0] });
    }
  },
  /** Zodiac hoop turning under the disc. */
  extra(materials) {
    const hoop = new THREE.Group();
    const add = (geo, mat, at, rot = [0, 0, 0]) => {
      const g = geo.index ? geo.toNonIndexed() : geo;
      g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 3).fill(1), 3));
      const mesh = new THREE.Mesh(g, mat);
      mesh.position.set(...at);
      mesh.rotation.set(...rot);
      hoop.add(mesh);
    };
    add(ring(10.55, 0.05, 110, 8), materials.gold, [0, -0.34, 0], [Q, 0, 0]);
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * TAU;
      add(gem(i % 3 ? 0.11 : 0.18), i % 3 ? materials.gold : materials.glow, [Math.sin(a) * 10.55, -0.34, Math.cos(a) * 10.55]);
    }
    hoop.userData.spin = 0.05;
    return hoop;
  },
};
