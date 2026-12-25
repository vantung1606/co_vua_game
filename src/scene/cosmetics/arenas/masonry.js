import { ball, box, cone, cyl, dome, lathe, lit, outline, ring, rock, seeded, slab, std, taper, TAU, tube } from '../kit.js';
import { marble, masonry, mineral, timber } from '../surfaces.js';
import { archway, deck, disc, FLOOR, polygon, sag } from './common.js';

const Q = TAU / 4;
const square = (h) => outline([[-h, -h], [h, -h], [h, h], [-h, h]]);

export const castle = {
  radius: 24,
  materials: () => ({
    stone: std('#ffffff', 0.95, 0, { map: masonry('#a79e8d', '#6f6859', ['#8f8675', '#bbb2a0', '#7d8068'], 101, [0.17, 0.17]), envMapIntensity: 0.25 }),
    floor: std('#ffffff', 0.95, 0, { map: masonry('#b5a88f', '#857a64', ['#9c9079', '#c8bca4'], 102, [0.2, 0.2], 5, 4), envMapIntensity: 0.2 }),
    wood: std('#6a472c', 0.85),
    iron: std('#37363a', 0.5, 0.8),
    roof: std('#8b3b2c', 0.8),
    blue: std('#2f5d92', 0.85, 0, { side: 2 }),
    red: std('#a33a2c', 0.85, 0, { side: 2 }),
    dark: std('#15120f', 1),
    fire: lit('#ffb454', '#ff7a1c', 2.4),
  }),
  floor(s) {
    s.add('floor', deck(square(24)));
    s.add('stone', deck(square(9.6), FLOOR + 0.02, 0.1, square(8.9)));
  },
  side(s, i) {
    const gate = i % 2 === 0;
    if (gate) {
      for (const x of [-12.5, 12.5]) s.add('stone', box(13, 6, 2), { at: [x, 3, 22] });
      s.add('stone', archway(12, 8.5, 5, 3, 2.6, 'pointed'), { at: [0, 0, 22] }).add('dark', box(5.2, 6, 0.2), { at: [0, 3, 23.1] });
      for (let k = -2; k <= 2; k++) s.add('iron', box(0.16, 5.6, 0.16), { at: [k * 0.95, 3.4, 21.6] });
      for (let k = 0; k < 4; k++) s.add('iron', box(5, 0.14, 0.16), { at: [0, 1.6 + k * 1.2, 21.6] });
      for (const x of [-6, 6]) s.add('stone', cyl(1.7, 1.9, 9.6, 14), { at: [x, 4.8, 21.8] }).add('stone', cyl(2, 1.7, 0.7, 14), { at: [x, 9.8, 21.8] });
    } else {
      s.add('stone', box(38, 6, 2), { at: [0, 3, 22] });
      for (const x of [-9, 0, 9]) s.add('stone', box(1.8, 6.4, 1), { at: [x, 3.2, 20.7] });
    }
    for (let x = -18; x <= 18; x += 2) if (!gate || Math.abs(x) > 7.5) s.add('stone', box(1.1, 0.95, 0.7), { at: [x, 6.45, 21.35] });
    s.add('stone', box(38, 0.35, 2.6), { at: [0, gate ? 5.85 : 6, 22] });
    // Corner drum tower with a tiled cone.
    s.add('stone', cyl(3.3, 3.8, 10, 20), { at: [22, 5, 22] }).add('stone', cyl(3.9, 3.3, 0.9, 20), { at: [22, 10.2, 22] });
    for (let k = 0; k < 10; k++) s.add('stone', box(1.2, 1, 0.6), { at: [22 + Math.sin((k / 10) * TAU) * 3.5, 11.1, 22 + Math.cos((k / 10) * TAU) * 3.5], rot: [0, (k / 10) * TAU, 0] });
    s.add('roof', cone(3.3, 4.6, 20), { at: [22, 13.2, 22] }).add('iron', cyl(0.05, 0.05, 2, 6), { at: [22, 16.2, 22] });
    for (const x of [-10.5, 10.5]) {
      s.add(i > 1 ? 'red' : 'blue', slab(outline([[-1.1, 0], [1.1, 0], [1.1, -3.3], [0, -4.1], [-1.1, -3.3]]), 0.06, 0), { at: [x, 5.6, gate ? 20.9 : 20.4] });
      s.add('iron', cyl(0.07, 0.07, 1.4, 6), { at: [x * 0.7, 2.9, 20.6], rot: [-0.45, 0, 0] }).add('fire', cone(0.26, 0.7, 7), { at: [x * 0.7, 3.8, 20.25] });
    }
    // Yard clutter along the wall.
    for (const [x, r] of [[14.5, 0.62], [15.8, 0.55], [15.2, 0.6]]) s.add('wood', lathe([[r * 0.8, 0], [r, 0.6], [r * 0.8, 1.2], [0, 1.2]], 14), { at: [x + (i % 2), 0, 19.2 - (x - 14.5) * 0.4] }).add('iron', ring(r * 0.98, 0.03, 16, 5), { at: [x + (i % 2), 0.62, 19.2 - (x - 14.5) * 0.4], rot: [Q, 0, 0] });
    s.add('wood', box(1.3, 1.1, 1.3), { at: [-15.2, 0.55, 19], rot: [0, 0.3, 0] }).add('wood', box(1, 0.9, 1), { at: [-15, 1.5, 19.1], rot: [0, 0.8, 0] });
  },
  animate: (m, t) => { m.fire.emissiveIntensity = 2.2 + Math.sin(t * 9) * 0.35 + Math.sin(t * 17) * 0.2; },
};

export const hall = {
  radius: 24,
  light: { sun: 0.92, hemi: 1.1 },
  materials: () => ({
    marble: std('#ffffff', 0.3, 0, { map: marble('#efe6d6', ['#dfd2bb', '#fbf6ec'], '#b49c74', 111, [0.12, 0.12], 6), envMapIntensity: 0.4 }),
    dark: std('#ffffff', 0.25, 0, { map: marble('#6b2a2e', ['#7d3438', '#551f24'], '#c99a72', 112, [0.12, 0.12], 6), envMapIntensity: 0.4 }),
    gold: std('#d8a03c', 0.28, 0.95),
    carpet: std('#a02331', 0.95),
    velvet: std('#7f1826', 0.8, 0, { side: 2 }),
    azure: std('#2b4f8f', 0.8),
    candle: lit('#ffe6b0', '#ffc05a', 2),
  }),
  floor(s) {
    s.add('marble', deck(square(24)));
    // Checkered border tiles and the processional carpet.
    for (let a = -7; a <= 7; a++) for (const b of [-5, 5]) if ((a + b) % 2) s.add('dark', box(2.2, 0.02, 2.2), { at: [b * 2.3, FLOOR + 0.012, a * 2.3] });
    for (const z of [1, -1]) {
      s.add('carpet', box(5.4, 0.05, 13), { at: [0, FLOOR + 0.03, z * 14.4] });
      for (const x of [-2.5, 2.5]) s.add('gold', box(0.16, 0.06, 13), { at: [x, FLOOR + 0.033, z * 14.4] });
    }
  },
  side(s, i) {
    const column = (x, z, h) => {
      s.add('marble', box(1.9, 0.5, 1.9), { at: [x, 0.25, z] });
      s.add('marble', cyl(0.62, 0.74, h, 18), { at: [x, 0.5 + h / 2, z] });
      for (let k = 0; k < 9; k++) s.add('marble', cyl(0.09, 0.1, h * 0.96, 5), { at: [x + Math.sin((k / 9) * TAU) * 0.68, 0.5 + h / 2, z + Math.cos((k / 9) * TAU) * 0.68] });
      s.add('gold', ring(0.78, 0.13, 20, 7), { at: [x, 0.66, z], rot: [Q, 0, 0] }).add('gold', lathe([[0.62, 0], [0.7, 0.2], [1.1, 0.75], [1.1, 0.95], [0, 0.95]], 18), { at: [x, 0.4 + h, z] });
    };
    if (i % 2) {
      for (const x of [-17.5, -10.5, -3.5, 3.5, 10.5, 17.5]) column(x, 19.5, 8.4);
      s.add('marble', box(40, 1.5, 2.3), { at: [0, 10.5, 19.5] }).add('gold', box(40.2, 0.3, 2.6), { at: [0, 11.3, 19.5] });
      // Swagged curtains and hanging chandeliers between the columns.
      for (const x of [-14, -7, 0, 7, 14]) {
        s.add('velvet', tube(sag([x - 2.7, 9.4, 19.5], [x + 2.7, 9.4, 19.5], 1.5), 0.42, 16, 7));
        if (Math.abs(x) !== 7) continue;
        s.add('gold', cyl(0.05, 0.05, 2.6, 6), { at: [x, 8.4, 18.6] }).add('gold', ring(1.1, 0.08, 24, 6), { at: [x, 7, 18.6], rot: [Q, 0, 0] });
        for (let k = 0; k < 8; k++) s.add('candle', cone(0.09, 0.42, 6), { at: [x + Math.sin((k / 8) * TAU) * 1.1, 7.35, 18.6 + Math.cos((k / 8) * TAU) * 1.1] });
      }
      return;
    }
    // Throne on a stepped dais.
    [[6.5, 0.4, 3.4], [5.4, 0.8, 2.6], [4.2, 1.2, 1.9]].forEach(([w, h, d]) => s.add('marble', box(w * 2, h, d * 2), { at: [0, h / 2, 22.6] }));
    s.add('gold', box(2.6, 0.9, 2), { at: [0, 1.65, 22.2] }).add('velvet', box(2.1, 0.25, 1.7), { at: [0, 2.2, 22.1] });
    s.add('gold', slab(outline([[-1.5, 0], [1.5, 0], [1.5, 3.4], [0.9, 4.3], [0, 5], [-0.9, 4.3], [-1.5, 3.4]]), 0.35, 0.06), { at: [0, 1.2, 23.3] });
    s.add('velvet', slab(outline([[-1.05, 0], [1.05, 0], [1.05, 3], [0, 4], [-1.05, 3]]), 0.1, 0), { at: [0, 1.9, 23.05] });
    s.mirror('gold', () => box(0.35, 0.9, 1.9), (x) => ({ at: [x * 1.25, 2.4, 22.1] }));
    s.mirror('gold', () => ball(0.32, 14, 10), (x) => ({ at: [x * 1.45, 4.9, 23.3] }));
    for (const x of [-15.5, -8.5, 8.5, 15.5]) column(x, 22.5, 9.4);
    for (const x of [-12, 12]) s.add(i ? 'velvet' : 'azure', box(3.6, 7.6, 0.16), { at: [x, 5.2, 23.2] }).add('gold', cyl(0.12, 0.12, 5, 8), { at: [x, 9.2, 23.1], rot: [0, 0, Q] }).add('gold', slab(outline([[-0.8, 0], [0.8, 0], [1, 1.1], [0.45, 0.6], [0, 1.4], [-0.45, 0.6], [-1, 1.1]]), 0.06, 0), { at: [x, 5, 23.02] });
    s.mirror('gold', () => lathe([[0.45, 0], [0.12, 0.2], [0.1, 2.1], [0.36, 2.35], [0, 2.35]], 14), (x) => ({ at: [x * 5.4, 0, 18.4] })).mirror('candle', () => cone(0.17, 0.6, 8), (x) => ({ at: [x * 5.4, 2.6, 18.4] }));
  },
};

export const desert = {
  radius: 23,
  materials: () => ({
    sand: std('#ffffff', 0.95, 0, { map: mineral('#e3c48e', ['#d3b178', '#f0d8a9', '#dcb981'], 121, [0.1, 0.1], 12000), envMapIntensity: 0.2 }),
    wall: std('#ffffff', 0.9, 0, { map: mineral('#ecd3a6', ['#dcbf8c', '#f7e6c4'], 122, [0.14, 0.14], 7000), envMapIntensity: 0.25 }),
    tile: std('#2a93a0', 0.28, 0.1),
    gold: std('#dca63f', 0.3, 0.9),
    water: std('#3fb0bd', 0.08, 0.15, { envMapIntensity: 1 }),
    leaf: std('#5f9a45', 0.8, 0, { side: 2 }),
    trunk: std('#94724a', 0.95),
    dark: std('#4c3424', 1),
  }),
  floor(s) {
    s.add('sand', deck(square(23)));
    s.add('wall', deck(square(10.2), FLOOR + 0.03, 0.2, square(8.7))).add('tile', deck(square(9.75), FLOOR + 0.045, 0.2, square(9.35)));
    // Long pools on both flanks.
    for (const x of [-14, 14]) {
      s.add('wall', deck(outline([[-1.9, -9.4], [1.9, -9.4], [1.9, 9.4], [-1.9, 9.4]]), 0.22, 0.4, outline([[-1.45, -8.95], [1.45, -8.95], [1.45, 8.95], [-1.45, 8.95]])).translate(x, 0, 0));
      s.add('water', box(3, 0.05, 18), { at: [x, 0.08, 0] });
      for (const z of [-6, 0, 6]) s.add('tile', cyl(0.55, 0.3, 0.3, 14), { at: [x, 0.3, z] }).add('gold', ball(0.16, 10, 8), { at: [x, 0.52, z] });
    }
  },
  side(s, i) {
    const w = 5.2;
    const front = i % 2 === 0;
    for (let k = -3; k <= 3; k++) {
      if (front && Math.abs(k) < 2) continue;
      s.add('wall', archway(w, 6.4, 3.1, 2.7, 1.3, 'horseshoe'), { at: [k * w, 0, 21] });
      s.add('tile', ring(1.86, 0.13, 22, 6, Math.PI * 1.15), { at: [k * w, 3.55, 20.3], rot: [0, 0, -0.24] });
      s.mirror('gold', () => cyl(0.2, 0.24, 2.6, 10), (x) => ({ at: [k * w + x * 1.75, 1.3, 20.25] }));
    }
    for (const x of front ? [-13, 13] : [0]) {
      const len = front ? w * 2 : w * 7;
      s.add('tile', box(len, 0.55, 1.5), { at: [x, 6.65, 21] }).add('wall', box(len, 0.4, 1.7), { at: [x, 7.1, 21] });
      for (let k = 0; k < len / 1.3; k++) s.add('wall', cone(0.42, 0.9, 4).rotateY(Q / 2), { at: [x - len / 2 + 0.65 + k * 1.3, 7.7, 21] });
    }
    if (front) {
      // Iwan gate under the turquoise dome.
      s.add('wall', archway(14, 10.5, 6.2, 4.4, 2.6, 'pointed'), { at: [0, 0, 21.4] }).add('dark', box(6.4, 9.4, 0.3), { at: [0, 4.7, 22.6] });
      s.add('tile', box(12.6, 0.7, 2.8), { at: [0, 9.7, 21.4] }).add('gold', box(14.4, 0.35, 3), { at: [0, 10.6, 21.4] });
      s.mirror('tile', () => box(0.5, 9.2, 0.2), (x) => ({ at: [x * 6.2, 4.6, 20.05] }));
      s.add('wall', cyl(4.6, 4.8, 1.8, 28), { at: [0, 11.5, 25] });
      s.add('tile', lathe([[4.5, 0], [5.1, 1.7], [4.5, 3.9], [2.2, 6.3], [0.5, 7.7], [0, 8]], 32, 24), { at: [0, 12.3, 25] });
      s.add('gold', ball(0.4, 14, 10), { at: [0, 20.6, 25] }).add('gold', cone(0.16, 1.5, 8), { at: [0, 21.6, 25] });
    } else {
      for (const x of [-15.6, 15.6]) s.add('wall', cyl(2, 2.2, 1.2, 20), { at: [x, 7.8, 21] }).add('tile', dome(2.1, 22, 10), { at: [x, 8.4, 21], scale: [1, 1.15, 1] }).add('gold', cone(0.12, 1.1, 8), { at: [x, 11.3, 21] });
    }
    // Minaret on the corner, two palms beside it.
    s.add('wall', cyl(1, 1.4, 13, 14), { at: [21, 6.5, 21] }).add('tile', cyl(1.6, 1.15, 0.7, 14), { at: [21, 10, 21] }).add('wall', cyl(1.7, 1.2, 0.8, 14), { at: [21, 13.2, 21] });
    s.add('tile', lathe([[1, 0], [1.25, 0.7], [0.7, 1.7], [0, 2.6]], 18, 12), { at: [21, 13.6, 21] });
    for (const x of [-17.6, 17.4]) {
      const h = 5 + (x > 0 ? 0.8 : 0);
      s.add('trunk', taper([[0, 0, 0], [0.3, h * 0.5, 0], [0, h, 0]], 0.28, 0.17, 10, 7), { at: [x, 0, 18] });
      for (let k = 0; k < 8; k++) s.add('leaf', taper([[0, 0, 0], [0, 0.55, 0.9], [0, 0.2, 1.9], [0, -0.7, 2.7]], 0.15, 0.02, 7, 4).scale(2, 0.6, 1).rotateY((k / 8) * TAU), { at: [x, h, 18] });
    }
  },
};

export const fortress = {
  radius: 25,
  /** Room for the moat below the deck. */
  sink: 1.3,
  light: { sun: 0.9, hemi: 0.95 },
  materials: () => ({
    stone: std('#ffffff', 0.85, 0.1, { map: masonry('#4d4148', '#241c21', ['#5f5058', '#392f35'], 131, [0.17, 0.17]), envMapIntensity: 0.35 }),
    floor: std('#ffffff', 0.6, 0.2, { map: mineral('#3b3238', ['#4a3f46', '#2a2328'], 132, [0.14, 0.14], 7000, 16, 'rgba(0,0,0,0.65)'), envMapIntensity: 0.4 }),
    lava: lit('#4a1204', '#ff4308', 1.35, { map: mineral('#ff9c45', ['#ff5a1a', '#ffe08a', '#7e1a04'], 133, [0.09, 0.09], 900, 14, 'rgba(60,8,0,0.8)'), emissiveMap: mineral('#ff8a35', ['#ff4a10', '#ffd27a', '#5a1002'], 133, [0.09, 0.09], 900, 14, 'rgba(30,4,0,0.9)') }),
    iron: std('#4e4348', 0.42, 0.85),
    bone: std('#cbbda3', 0.8),
    glow: lit('#ff7a3c', '#ff3c0c', 2.2),
  }),
  floor(s) {
    s.add('floor', deck(polygon(8, 17.4, TAU / 16), FLOOR, 1.4));
    s.add('lava', deck(disc(23.4), -0.62, 0.3));
    s.add('stone', deck(square(28.5), -0.42, 1.2, disc(23)));
    s.around('iron', 8, 15.4, () => [box(9, 0.04, 0.22)], { y: FLOOR + 0.02 });
    s.around('iron', 24, 16, (i) => [cone(0.2, i % 3 ? 0.55 : 1.1, 4)], { y: 0.2, start: 0.13 });
  },
  side(s, i) {
    // Curtain wall of leaning blades on the far bank of the moat.
    for (let k = -5; k <= 5; k++) {
      if (i % 2 === 0 && Math.abs(k) < 2) continue;
      const h = 6.5 + ((k * 7 + i * 3 + 70) % 4) * 0.9;
      s.add('stone', box(3.5, h, 2), { at: [k * 3.3, h / 2 - 0.6, 24 + Math.abs(k) * 0.12] });
      s.add('iron', cone(0.8, 3.2, 4), { at: [k * 3.3 - 0.9, h + 0.9, 24], rot: [0.16, 0.4, 0], flat: true }).add('iron', cone(0.6, 2.2, 4), { at: [k * 3.3 + 0.9, h + 0.4, 24], rot: [0.16, 0.2, 0], flat: true });
      if (k % 2) s.add('glow', box(0.5, 1.7, 0.2), { at: [k * 3.3, h * 0.55, 22.95] }).add('glow', cone(0.35, 0.6, 4), { at: [k * 3.3, h * 0.55 + 1.1, 22.95], scale: [1, 1, 0.3] });
    }
    if (i % 2 === 0) {
      s.add('floor', box(5.4, 0.5, 9), { at: [0, -0.31, 20.4] });
      for (const x of [-2.6, 2.6]) for (const z of [17.4, 19.4, 21.4]) s.add('iron', box(0.16, 1, 0.16), { at: [x, 0.4, z] });
      s.add('stone', archway(11, 9.5, 4.8, 3.4, 2.4, 'pointed'), { at: [0, -0.4, 24.2] });
      // Skull keystone with horns.
      s.add('bone', ball(1.05, 18, 14), { at: [0, 8.3, 22.7], scale: [1, 1.1, 0.8] }).add('bone', box(1, 0.6, 0.7), { at: [0, 7.25, 22.6] });
      s.mirror('glow', () => ball(0.24, 10, 8), (x) => ({ at: [x * 0.4, 8.35, 21.95] })).mirror('bone', (x) => taper([[x * 0.8, 8.9, 22.8], [x * 2.3, 9.3, 22.6], [x * 3.1, 10.6, 22.2], [x * 2.6, 11.8, 21.9]], 0.36));
      s.mirror('stone', () => cyl(1.5, 2, 12, 8), (x) => ({ at: [x * 6.4, 5.4, 24.2], flat: true })).mirror('iron', () => cone(1.9, 5, 8), (x) => ({ at: [x * 6.4, 13.8, 24.2], flat: true }));
    }
    // Corner spire; chains sag from it to the deck.
    s.add('stone', cyl(1.9, 3, 14, 8), { at: [20.5, 6.4, 20.5], flat: true }).add('iron', cone(2.5, 7, 8), { at: [20.5, 16.8, 20.5], flat: true });
    for (const [x, z] of [[8.5, 13.2], [13.2, 8.5]]) {
      s.add('iron', cyl(0.24, 0.32, 1.7, 6), { at: [x, 0.8, z] });
      const pts = sag([19.4, 8.5, 19.4], [x, 1.5, z], 2.2, 26);
      pts.forEach((p, k) => s.add('iron', ring(0.24, 0.07, 9, 5), { at: p, rot: [k % 2 ? Q : 0, Math.atan2(x - 19.4, z - 19.4) + Q, 0.5] }));
    }
  },
  animate: (m, t) => { m.lava.emissiveMap.offset.set(t * 0.006, t * 0.004); m.lava.emissiveIntensity = 1.25 + Math.sin(t * 0.9) * 0.2; },
};

export const sanctuary = {
  radius: 21,
  materials: () => ({
    turf: std('#ffffff', 1, 0, { map: mineral('#6b8f45', ['#7da352', '#557536', '#8db45f'], 141, [0.12, 0.12], 12000), envMapIntensity: 0.2 }),
    stone: std('#ffffff', 0.95, 0, { map: mineral('#8b8b80', ['#75776b', '#a3a295', '#7a8763'], 142, [0.2, 0.2], 7000, 10), envMapIntensity: 0.25 }),
    moss: std('#76a047', 1),
    bark: std('#ffffff', 0.98, 0, { map: timber('#6a5038', '#3f2d1d', '#86694b', 143, [0.2, 0.2]), envMapIntensity: 0.15 }),
    leaf: std('#5f9343', 0.9),
    rune: lit('#a8ffcf', '#3fe39a', 1.8),
    cap: lit('#7fe8d8', '#2ec7b4', 0.9),
    stem: std('#f1ecd2', 0.8),
  }),
  floor(s) {
    s.add('turf', deck(disc(21)));
    const rnd = seeded(144);
    for (const [r, n] of [[11.2, 26], [13, 30]]) {
      s.around('stone', n, r, () => [box((TAU * r) / n - 0.22 - rnd() * 0.15, 0.14, 1.2 + rnd() * 0.3)], { y: FLOOR + 0.02 });
    }
    s.around('moss', 26, 12.1, () => [ball(0.2 + rnd() * 0.22, 8, 5).scale(1.5, 0.35, 1)], { y: FLOOR });
  },
  side(s, i) {
    const rnd = seeded(145 + i);
    const slabStone = (x, z, w, h, yaw) => {
      s.add('stone', cyl(w * 0.42, w * 0.56, h, 7), { at: [x, h / 2 - 0.1, z], rot: [(rnd() - 0.5) * 0.08, yaw, (rnd() - 0.5) * 0.08], scale: [1.15, 1, 0.75], flat: true });
      s.add('moss', ball(w * 0.5, 10, 6), { at: [x, h - 0.05, z], scale: [1, 0.25, 0.7] });
      const [nx, nz] = [x - Math.sin(yaw) * w * 0.4, z - Math.cos(yaw) * w * 0.4];
      s.add('rune', ring(0.24, 0.045, 14, 5), { at: [nx, h * 0.6, nz], rot: [0, yaw, 0] }).add('rune', box(0.08, 0.95, 0.06), { at: [nx, h * 0.42, nz], rot: [0, yaw, 0] });
    };
    for (const a of [-0.3, 0, 0.3]) {
      const r = 18.6;
      const [x, z] = [Math.sin(a) * r, Math.cos(a) * r];
      const [tx, tz] = [Math.cos(a), -Math.sin(a)];
      if (a === 0) {
        // Trilithon on the axis.
        slabStone(x - 2.4, z, 1.7, 5.2, 0);
        slabStone(x + 2.4, z, 1.7, 5.2, 0);
        s.add('stone', box(7.4, 1.15, 1.6), { at: [x, 5.6, z], rot: [0, 0, 0.02] }).add('moss', ball(1, 12, 7), { at: [x + 1, 6.15, z], scale: [2.4, 0.3, 0.8] });
      } else slabStone(x + tx * 0.6, z + tz * 0.6, 1.9, 3.8 + rnd() * 1.3, a);
    }
    slabStone(Math.sin(0.785) * 18.8, Math.cos(0.785) * 18.8, 2.3, 5.6, 0.785);
    for (let k = 0; k < 6; k++) {
      const a = -0.7 + k * 0.27 + rnd() * 0.08;
      const r = 15.6 + rnd() * 1.7;
      const h = 0.4 + rnd() * 0.9;
      const [x, z] = [Math.sin(a) * r, Math.cos(a) * r];
      s.add('stem', cyl(0.09, 0.14, h, 7), { at: [x, h / 2, z] }).add('cap', dome(0.42 + rnd() * 0.24, 14, 7), { at: [x, h, z], scale: [1, 0.7, 1] });
    }
    if (i === 1 || i === 3) {
      // Thousand-year oak behind each flank.
      const root = [0, 0, 27];
      s.add('bark', lathe([[4, 0], [2.4, 1.6], [1.9, 5], [2.2, 8.5], [0, 10]], 18, 18), { at: root });
      for (let k = 0; k < 7; k++) s.add('bark', taper([[0, 0.8, 1.6], [0.3, 0.6, 3.6], [0, -0.2, 5.6]], 0.7, 0.12, 8, 6).rotateY((k / 7) * TAU), { at: root });
      for (let k = 0; k < 7; k++) s.add('bark', taper([[0, 7.5, 0.4], [0, 9.6, 3], [0.5, 12, 6.5]], 0.75, 0.18, 9, 6).rotateY((k / 7) * TAU + 0.3), { at: root });
      for (let k = 0; k < 12; k++) {
        const a = k * 2.4;
        const d = k < 7 ? 6.4 : 3;
        s.add('leaf', rock(3.1 + rnd() * 0.8, 1), { at: [Math.sin(a) * d, (k < 7 ? 12.4 : 15) + rnd() * 1.4, 27 + Math.cos(a) * d], scale: [1.1, 0.72, 1.1], tint: rnd() > 0.5 ? '#ffffff' : '#d8efb0' });
      }
    }
  },
  animate: (m, t) => { m.rune.emissiveIntensity = 1.4 + Math.sin(t * 1.1) * 0.7; },
};
