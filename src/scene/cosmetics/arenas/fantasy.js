import * as THREE from 'three';
import { ball, box, cone, cyl, dome, gem, glass, lathe, lit, outline, paint, ring, rock, seeded, slab, std, taper, TAU, tube, warp } from '../kit.js';
import { circuit, frost, marble, mineral, starlit } from '../surfaces.js';
import { deck, disc, FLOOR, polygon, sag } from './common.js';

const Q = TAU / 4;
/** Six-sided crystal, base at y = 0. */
const spire = (r, h, sides = 6) => lathe([[r * 0.8, 0], [r, h * 0.7], [0, h]], sides);

export const icetemple = {
  radius: 21,
  materials: () => ({
    mirror: std('#ffffff', 0.08, 0.1, { map: frost('#8fc6de', ['#b9e1f0', '#6fadcb', '#d8f1f8'], 151, [0.07, 0.07]), envMapIntensity: 0.9 }),
    ice: glass('#b5dff0', 0.93, { roughness: 0.2, emissive: '#5fa9cb', emissiveIntensity: 0.2, envMapIntensity: 0.8 }),
    frostStone: std('#ffffff', 0.6, 0, { map: frost('#cfe6f0', ['#ffffff', '#a9cfe0'], 152, [0.16, 0.16]), envMapIntensity: 0.4 }),
    snow: std('#fbfdff', 0.95),
    core: lit('#bff2ff', '#4fd2ff', 1.8),
  }),
  floor(s) {
    s.add('mirror', deck(polygon(6, 20.5, 0)));
    s.add('frostStone', deck(polygon(6, 21, 0), FLOOR + 0.05, 0.4, polygon(6, 19.8, 0)));
    s.around('frostStone', 6, 12.4, () => [box(0.35, 0.05, 5.5)], { y: FLOOR + 0.01, start: 0 });
  },
  side(s, i) {
    const rnd = seeded(153 + i);
    const pillar = (x, z, h, whole = true) => {
      s.add('frostStone', cyl(1.25, 1.4, 0.7, 6), { at: [x, 0.3, z], flat: true });
      s.add('ice', cyl(0.72, 0.86, h, 6), { at: [x, 0.6 + h / 2, z], flat: true });
      if (whole) {
        s.add('frostStone', cyl(1.35, 0.8, 0.9, 6), { at: [x, h + 1, z], flat: true }).add('snow', dome(1.25, 14, 6), { at: [x, h + 1.4, z], scale: [1, 0.35, 1] });
        for (let k = 0; k < 6; k++) s.add('ice', cone(0.12, 0.5 + rnd() * 0.7, 5).rotateX(Math.PI), { at: [x + Math.sin(k) * 1.05, h + 0.35, z + Math.cos(k) * 1.05], flat: true });
      } else for (let k = 0; k < 3; k++) s.add('ice', spire(0.36, 1.1 + rnd(), 5), { at: [x + Math.sin(k * 2.1) * 0.35, h + 0.4, z + Math.cos(k * 2.1) * 0.35], rot: [Math.cos(k * 2.1) * 0.25, 0, -Math.sin(k * 2.1) * 0.25], flat: true });
    };
    for (const x of [-14.5, -9.5, 9.5, 14.5]) pillar(x, 18.6 - (Math.abs(x) > 10 ? 1.2 : 0), 6 + rnd() * 1.6, rnd() > 0.35);
    if (i % 2 === 0) {
      s.add('frostStone', box(17.5, 1.1, 1.8), { at: [0, 9.3, 20.6] }).add('snow', box(17.5, 0.35, 1.9), { at: [0, 9.95, 20.6] });
      for (const x of [-7.6, 7.6]) pillar(x, 20.6, 7.8);
      s.add('core', gem(0.9), { at: [0, 11.3, 20.6], scale: [0.8, 1.6, 0.8], flat: true });
      // Two crystal sentinels leaning on their spears.
      for (const x of [-4.2, 4.2]) {
        const at = (dx, y, dz = 0) => [x + dx * Math.sign(x), y, 19.2 + dz];
        s.add('frostStone', cyl(1.3, 1.5, 0.8, 8), { at: at(0, 0.4), flat: true });
        s.add('ice', cyl(0.55, 0.95, 2.6, 7), { at: at(0, 2), flat: true }).add('ice', cyl(1.05, 0.6, 1.6, 7), { at: at(0, 4), flat: true });
        for (const k of [-1, 1]) s.add('ice', gem(0.62), { at: at(k * 1.05, 4.7), flat: true }).add('ice', cyl(0.2, 0.26, 2, 6), { at: at(k * 1.2, 3.6, -0.15), rot: [0.15, 0, 0], flat: true });
        s.add('ice', gem(0.55), { at: at(0, 5.5), scale: [0.9, 1.25, 0.9], flat: true }).add('core', box(0.5, 0.1, 0.1), { at: at(0, 5.55, -0.48) });
        s.add('ice', spire(0.18, 1, 5), { at: at(-0.3, 5.9), flat: true }).add('ice', spire(0.18, 1, 5), { at: at(0.3, 5.9), flat: true }).add('ice', spire(0.2, 1.4, 5), { at: at(0, 6), flat: true });
        s.add('frostStone', cyl(0.07, 0.07, 6.6, 6), { at: at(-1.35, 3.6, -0.4) }).add('core', spire(0.24, 1.2, 4), { at: at(-1.35, 6.8, -0.4), flat: true });
      }
    } else {
      for (let k = 0; k < 9; k++) s.add('ice', spire(0.5 + rnd() * 0.6, 2 + rnd() * 4.5, 6), { at: [(k - 4) * 1.6, -0.2, 21 + rnd() * 1.6], rot: [0.1 + rnd() * 0.25, rnd() * 3, (rnd() - 0.5) * 0.4], flat: true });
    }
    for (let k = 0; k < 6; k++) s.add('snow', ball(1, 12, 7), { at: [-15 + k * 6, -0.05, 20.4 + rnd()], scale: [2.4, 0.5, 1.3] });
  },
};

export const crystalpalace = {
  radius: 20,
  materials: () => ({
    glass: std('#ffffff', 0.12, 0.1, { map: marble('#cfe3ee', ['#e6f2f8', '#b9d3e4', '#d6cdf0'], '#ffffff', 161, [0.09, 0.09], 12), envMapIntensity: 0.7 }),
    violet: glass('#8f70dc', 0.9, { emissive: '#4a2a9c', emissiveIntensity: 0.4, envMapIntensity: 0.9 }),
    pale: glass('#cdeaf7', 0.88, { emissive: '#7ab4d4', emissiveIntensity: 0.25, envMapIntensity: 0.9 }),
    silver: std('#d7dfe8', 0.18, 0.95),
    core: lit('#f3dcff', '#c26bff', 1.6),
  }),
  floor(s) {
    s.add('glass', deck(polygon(12, 19.5, TAU / 24)));
    s.add('silver', deck(polygon(12, 19.9, TAU / 24), FLOOR + 0.04, 0.4, polygon(12, 19.35, TAU / 24)));
    s.around('silver', 12, 14.8, () => [box(0.12, 0.03, 8.6)], { y: FLOOR + 0.01 });
    s.around('core', 12, 11.4, () => [gem(0.16)], { y: FLOOR + 0.05, start: TAU / 24 });
  },
  side(s, i) {
    // One quarter of a crown: points rise toward each axis.
    const rnd = seeded(162 + i);
    for (let k = 0; k < 9; k++) {
      const a = -0.7 + k * 0.175;
      const c = 1 - Math.abs(a) / 0.8;
      const [x, z] = [Math.sin(a) * 19.6, Math.cos(a) * 19.6];
      const h = 5 + c * 9 + rnd() * 1.5;
      s.add(k % 2 ? 'pale' : 'violet', spire(0.85 + c * 0.75, h, 6), { at: [x, -0.4, z], rot: [Math.cos(a) * 0.16, a, -Math.sin(a) * 0.16], flat: true });
      s.add(k % 2 ? 'violet' : 'pale', spire(0.5, h * 0.45, 6), { at: [Math.sin(a + 0.08) * 18.2, -0.3, Math.cos(a + 0.08) * 18.2], rot: [Math.cos(a) * 0.32, a, -Math.sin(a) * 0.32], flat: true });
      if (k % 2 === 0) s.add('violet', spire(1.2 + rnd() * 0.6, h * 0.8, 6), { at: [Math.sin(a) * 23.5, -0.8, Math.cos(a) * 23.5], rot: [Math.cos(a) * 0.3, a, -Math.sin(a) * 0.3], flat: true });
    }
    s.add('silver', ring(20.2, 0.2, 26, 7, TAU / 4), { at: [0, 2.3, 0], rot: [Q, 0, TAU / 8] });
    s.add('silver', ring(20.9, 0.13, 26, 7, TAU / 4), { at: [0, 4.4, 0], rot: [Q, 0, TAU / 8] });
    // Floating shard with a lit heart above every axis.
    s.add('pale', gem(1.4), { at: [0, 16.8, 22.4], scale: [0.8, 1.7, 0.8], flat: true }).add('core', gem(0.6), { at: [0, 16.8, 22.4], scale: [0.8, 1.7, 0.8], flat: true });
  },
  animate: (m, t) => { m.core.emissiveIntensity = 1.4 + Math.sin(t * 1.4) * 0.5; },
};

export const island = {
  radius: 20,
  /** The surroundings drop this far below, so the arena hangs in the air. */
  sink: 17,
  materials: () => ({
    turf: std('#ffffff', 1, 0, { map: mineral('#86b659', ['#98c867', '#6d9c48', '#a7d076'], 171, [0.12, 0.12], 12000), envMapIntensity: 0.2 }),
    stone: std('#ffffff', 0.95, 0, { map: mineral('#8e7d68', ['#766653', '#a69580', '#687052'], 172, [0.13, 0.13], 8000, 14), envMapIntensity: 0.2 }),
    paving: std('#ffffff', 0.95, 0, { map: mineral('#cbbd9f', ['#b8a988', '#dccfb4'], 173, [0.3, 0.3], 7000, 6), envMapIntensity: 0.2 }),
    wood: std('#8a6038', 0.9),
    rope: std('#c9ab78', 0.95),
    leaf: std('#5f9f4a', 0.9),
    bloom: std('#f6e27a', 0.8),
  }),
  floor(s) {
    const edge = (a) => 1 + 0.045 * Math.sin(a * 5 + 1) + 0.03 * Math.sin(a * 9);
    const bend = (geo) => warp(geo, (v) => { const k = edge(Math.atan2(v.x, v.z)); v.x *= k; v.z *= k; });
    s.add('turf', bend(cyl(19.2, 19, 0.9, 72)), { at: [0, FLOOR - 0.45, 0] });
    s.add('stone', warp(lathe([[19, 0], [18.4, -2.2], [14, -6], [8.5, -10], [4, -15.5], [0, -19]], 48, 18), (v) => {
      const a = Math.atan2(v.x, v.z);
      const k = edge(a) * (1 + (0.08 * Math.sin(a * 7 + v.y * 0.6) + 0.05 * Math.sin(a * 15 - v.y)) * Math.min(1, -v.y / 3));
      v.x *= k;
      v.z *= k;
    }), { at: [0, -0.8, 0], flat: true });
    const rnd = seeded(174);
    for (const r of [10.9, 12.3]) s.around('paving', 28, r, () => [box((TAU * r) / 28 - 0.3 - rnd() * 0.2, 0.12, 1.1)], { y: FLOOR });
    s.around('bloom', 60, 0, () => { const r = 13.6 + rnd() * 4.6; return [ball(0.09, 6, 5), { at: [0, 0, r] }]; }, { y: 0.06 });
  },
  side(s, i) {
    const rnd = seeded(175 + i);
    const tree = (x, z, h) => {
      s.add('wood', taper([[0, 0, 0], [0.12, h * 0.4, 0], [0, h * 0.75, 0]], 0.26, 0.12, 8, 7), { at: [x, 0, z] });
      [[0, 1, 0, 1.25], [0.8, 0.75, 0.3, 0.9], [-0.7, 0.78, -0.3, 0.95]].forEach(([dx, k, dz, r]) => s.add('leaf', rock(r, 1), { at: [x + dx, h * k, z + dz], scale: [1, 0.8, 1], tint: rnd() > 0.5 ? '#ffffff' : '#dff0b0' }));
    };
    // Rope bridge to a smaller island.
    const far = 33 + (i % 2) * 3;
    const y1 = i % 2 ? 1.6 : -0.6;
    for (const x of [-1.2, 1.2]) {
      s.add('wood', cyl(0.16, 0.2, 2, 7), { at: [x, 0.9, 18.6] }).add('wood', cyl(0.16, 0.2, 2, 7), { at: [x, y1 + 0.9, far - 4.6] });
      s.add('rope', tube(sag([x, 1.7, 18.6], [x, y1 + 1.7, far - 4.6], 0.9), 0.06, 16, 5)).add('rope', tube(sag([x, 0, 18.6], [x, y1, far - 4.6], 0.9), 0.06, 16, 5));
    }
    const planks = sag([0, 0.02, 18.4], [0, y1 + 0.02, far - 4.4], 0.9, 20);
    planks.forEach((p, k) => s.add('wood', box(2.3, 0.1, 0.42), { at: p, rot: [0, (rnd() - 0.5) * 0.08, 0], tint: k % 3 ? '#ffffff' : '#d8c4a8' }));
    s.add('turf', cyl(5, 4.8, 0.7, 20), { at: [0, y1 - 0.3, far] });
    s.add('stone', warp(lathe([[4.8, 0], [4, -1.6], [2, -4], [0, -6.8]], 18, 10), (v) => { const k = 1 + 0.12 * Math.sin(Math.atan2(v.x, v.z) * 5 + v.y); v.x *= k; v.z *= k; }), { at: [0, y1 - 0.6, far], flat: true });
    tree(2.2, far + 1, 3.8);
    if (i % 2) s.add('stone', cyl(0.5, 0.6, 3.4, 8), { at: [-2, y1 + 1.6, far + 1], flat: true }).add('stone', cyl(0.5, 0.6, 1.6, 8), { at: [-0.4, y1 + 0.7, far + 2.4], flat: true });
    else tree(-2, far + 1.4, 3);
    // Weathered colonnade on the diagonal.
    for (const [a, h] of [[0.62, 4.6], [0.785, 5.4], [0.95, 3]]) {
      const [x, z] = [Math.sin(a) * 17.4, Math.cos(a) * 17.4];
      s.add('paving', cyl(0.8, 0.9, 0.4, 8), { at: [x, 0.15, z], flat: true }).add('paving', cyl(0.48, 0.56, h, 12), { at: [x, h / 2 + 0.3, z] });
      if (h > 4) s.add('paving', box(1.5, 0.4, 1.5), { at: [x, h + 0.5, z], rot: [0, a, 0] });
    }
    tree(-8.6, 16.2, 4.2);
  },
};

export const cyberarena = {
  radius: 27,
  light: { hemi: 1.05 },
  materials: () => ({
    steel: std('#ffffff', 0.38, 0.6, { map: circuit('#3a455f', '#6fd3e6', 181, [0.06, 0.06], 60), envMapIntensity: 0.6 }),
    dark: std('#1a2032', 0.45, 0.7),
    seat: std('#4a5876', 0.55, 0.45),
    cyan: lit('#5fe6f7', '#16c4e0', 2),
    pink: lit('#ff80b4', '#ff2d7c', 2),
    screen: hologram(),
  }),
  floor(s) {
    s.add('steel', deck(polygon(8, 18.6, TAU / 16)));
    s.around('cyan', 8, 17, () => [box(12.6, 0.05, 0.12)], { y: FLOOR + 0.02 });
    s.around('pink', 8, 13.9, (i) => [box(i % 2 ? 0.14 : 0.34, 0.05, 3.4)], { y: FLOOR + 0.02 });
  },
  side(s, i) {
    const tone = i === 2 || i === 3 ? 'pink' : 'cyan';
    // Tiered stands wrap both faces of the octagon.
    for (const [yaw, dist, w] of [[0, 18.4, i % 2 ? 14 : 0], [TAU / 8, 18.8, 14]]) {
      if (!w) continue;
      for (let k = 0; k < 4; k++) {
        const r = dist + k * 1.9;
        const h = 1.1 + k * 1.15;
        const put = (dx, y, dz = 0) => [Math.cos(yaw) * dx + Math.sin(yaw) * (r + dz), y, -Math.sin(yaw) * dx + Math.cos(yaw) * (r + dz)];
        const width = w + k * 1.5;
        s.add('dark', box(width, h, 1.9), { at: put(0, h / 2, 0.95), rot: [0, yaw, 0] });
        s.add(tone, box(width, 0.06, 0.08), { at: put(0, h, 0.02), rot: [0, yaw, 0] });
        for (let c = 0; c < Math.floor(width / 1.25); c++) s.add('seat', box(0.8, 0.62, 0.55), { at: put((c - (Math.floor(width / 1.25) - 1) / 2) * 1.25, h + 0.31, 1.05), rot: [-0.12, yaw, 0] });
      }
    }
    if (i % 2 === 0) {
      // Player gate: nested light hoops.
      s.add('dark', ring(4.4, 0.62, 8, 8), { at: [0, 4, 21.5], rot: [0, 0, TAU / 16], flat: true });
      s.add(tone, ring(3.72, 0.12, 48, 6), { at: [0, 4, 21] }).add(tone, ring(4.95, 0.09, 48, 6), { at: [0, 4, 21] });
      s.add('dark', box(6, 0.35, 5), { at: [0, 0.05, 20.6] });
      for (const x of [-6.4, 6.4]) s.add('dark', box(1.1, 9.5, 1.4), { at: [x, 4.7, 21.6] }).add(tone, box(0.16, 8.2, 0.1), { at: [x, 4.7, 20.85] });
    } else {
      s.add('screen', new THREE.PlaneGeometry(13, 5.2).rotateY(Math.PI), { at: [0, 11, 24.5], rot: [0.16, 0, 0] });
      s.add('dark', box(13.8, 0.4, 0.4), { at: [0, 8.1, 24.9] }).add('dark', box(13.8, 0.4, 0.4), { at: [0, 13.9, 24.1] });
      for (const x of [-7.4, 7.4]) s.add('dark', cyl(0.24, 0.4, 14, 8), { at: [x, 7, 26.4] });
    }
    // Corner floodlight mast.
    s.add('dark', cyl(0.3, 0.6, 13, 8), { at: [21, 6.5, 21] }).add('dark', box(4, 1.7, 0.6), { at: [20.6, 13.4, 20.6], rot: [0.3, TAU / 8, 0] });
    for (let k = -1; k <= 1; k++) s.add(tone, box(0.9, 1, 0.1), { at: [20.3 + k * 0.85, 13.3, 20.3 - k * 0.85], rot: [0.3, TAU / 8, 0] });
  },
  animate: (m, t) => { m.screen.opacity = 0.86 + Math.sin(t * 13) * 0.03; m.screen.map.offset.x = (t * 0.02) % 1; },
};

/** Scoreboard: board diagram, ticker and scan lines. */
function hologram() {
  const map = paint(512, (ctx, s) => {
    ctx.fillStyle = '#071826';
    ctx.fillRect(0, 0, s, s);
    ctx.fillStyle = '#2fd3ea';
    for (let k = 0; k < 2; k++) {
      const ox = 26 + k * 256;
      for (let r = 0; r < 8; r++) for (let f = 0; f < 8; f++) if ((r + f) % 2) ctx.fillRect(ox + f * 14, 190 + r * 14, 13, 13);
      ctx.font = 'bold 40px "Be Vietnam Pro", sans-serif';
      ctx.fillText('ROUND', ox + 124, 232);
      ctx.fillStyle = '#ff6fa8';
      ctx.fillText('1 : 0', ox + 124, 286);
      ctx.fillStyle = '#2fd3ea';
    }
    ctx.fillRect(0, 160, s, 4);
    ctx.fillRect(0, 330, s, 4);
    ctx.fillStyle = 'rgba(0,0,0,0.22)';
    for (let y = 0; y < s; y += 5) ctx.fillRect(0, y, s, 2);
  });
  map.wrapS = THREE.RepeatWrapping;
  map.repeat.set(1, 0.39);
  map.offset.set(0, 0.32);
  return new THREE.MeshBasicMaterial({ map, transparent: true, opacity: 0.88, side: THREE.DoubleSide, depthWrite: false, fog: false });
}

export const celestialgarden = {
  radius: 20,
  materials: () => ({
    marble: std('#ffffff', 0.35, 0, { map: marble('#f4ecda', ['#e6dabd', '#fffaf0', '#dfe3f2'], '#cdb27a', 191, [0.1, 0.1], 7), envMapIntensity: 0.4 }),
    night: std('#ffffff', 0.4, 0.1, { map: starlit('#2b3270', '#e6e2ff', 192, [0.13, 0.13]), envMapIntensity: 0.4 }),
    gold: std('#dcae48', 0.25, 0.95),
    cloud: std('#ffffff', 1, 0, { emissive: '#aeb8dc', emissiveIntensity: 0.25 }),
    leaf: std('#8fae7a', 0.9),
    petal: std('#e7d9ff', 0.8),
    glow: lit('#fff0c0', '#ffd069', 1.7),
  }),
  floor(s) {
    s.add('marble', deck(disc(19.5)));
    s.add('night', deck(disc(16.4), FLOOR + 0.012, 0.3, disc(11.6)));
    for (const r of [11.6, 16.4, 19.4]) s.add('gold', ring(r, 0.07, 96, 6), { at: [0, FLOOR + 0.01, 0], rot: [Q, 0, 0] });
    for (let k = 0; k < 28; k++) { const a = (k / 28) * TAU; s.add('glow', gem(k % 7 ? 0.1 : 0.2), { at: [Math.sin(a) * 14, FLOOR + 0.03, Math.cos(a) * 14], scale: [1, 0.4, 1], flat: true }); }
  },
  side(s, i) {
    const rnd = seeded(193 + i);
    for (let k = 0; k < 13; k++) {
      const a = -0.78 + (k / 12) * 1.56;
      const r = 20.4 + rnd() * 2.2;
      s.add('cloud', ball(1.6 + rnd() * 1.3, 14, 10), { at: [Math.sin(a) * r, -0.9 + rnd() * 0.5, Math.cos(a) * r], scale: [1.35, 0.72, 1] });
    }
    // Twisted columns with orbs.
    for (const a of [0.5, 0.785, 1.07]) {
      const [x, z] = [Math.sin(a) * 18, Math.cos(a) * 18];
      const h = a === 0.785 ? 6.6 : 5.2;
      s.add('marble', cyl(0.85, 1, 0.5, 20), { at: [x, 0.2, z] });
      for (let k = 0; k < 3; k++) s.add('marble', taper(Array.from({ length: 14 }, (_, n) => { const t = (n / 13) * 5 + (k / 3) * TAU; return [Math.sin(t) * 0.26, (n / 13) * h, Math.cos(t) * 0.26]; }), 0.27, 0.24, 26, 8), { at: [x, 0.4, z] });
      s.add('gold', cyl(0.75, 0.5, 0.4, 20), { at: [x, h + 0.6, z] }).add('glow', ball(0.5, 18, 12), { at: [x, h + 1.25, z] });
    }
    if (i % 2 === 0) {
      // Moon gate.
      s.add('marble', ring(4.2, 0.62, 56, 12), { at: [0, 4.1, 20] }).add('gold', ring(3.55, 0.09, 56, 6), { at: [0, 4.1, 19.6] }).add('gold', ring(4.86, 0.09, 56, 6), { at: [0, 4.1, 19.7] });
      s.add('marble', box(8, 0.7, 2.2), { at: [0, 0.05, 20] });
      s.add('gold', slab(outline(Array.from({ length: 10 }, (_, k) => { const a = (k / 10) * TAU; const r = k % 2 ? 0.42 : 1; return [Math.sin(a) * r, Math.cos(a) * r]; })), 0.16, 0.04), { at: [0, 9.6, 20] });
      for (const x of [-6.6, 6.6]) s.add('marble', lathe([[0.8, 0], [0.3, 0.3], [0.35, 0.7], [1.1, 1.3], [0, 1.3]], 20), { at: [x, 0, 18.6] }).add('leaf', ball(0.9, 12, 8), { at: [x, 1.6, 18.6], scale: [1, 0.8, 1] });
    } else {
      s.add('marble', lathe([[2.6, 0], [2.4, 0.5], [1.1, 0.9], [0.8, 2.2], [1.3, 2.7], [0, 2.7]], 28), { at: [0, 0, 20.5] });
    }
    for (let k = 0; k < 9; k++) {
      const a = -0.42 + k * 0.1 + rnd() * 0.05;
      const r = 17.4 + rnd() * 0.9;
      s.add('leaf', ball(0.3 + rnd() * 0.2, 9, 6), { at: [Math.sin(a) * r, 0.05, Math.cos(a) * r], scale: [1, 0.6, 1] }).add('petal', gem(0.13), { at: [Math.sin(a) * r, 0.35, Math.cos(a) * r] });
    }
  },
  /** Armillary spheres turning on the two side pedestals. */
  extra(m) {
    const group = new THREE.Group();
    const spheres = [1, -1].map((side) => {
      const g = new THREE.Group();
      g.position.set(side * 20.5, 5.6, 0);
      const hoops = [[2.7, 0.3], [2.3, 1.2], [1.9, 2.2]].map(([r, tilt]) => {
        const hoop = new THREE.Mesh(white(ring(r, 0.09, 60, 8)), m.gold);
        hoop.rotation.set(tilt, tilt * 0.6, 0);
        g.add(hoop);
        return hoop;
      });
      g.add(new THREE.Mesh(white(ball(0.75, 22, 16)), side > 0 ? m.glow : m.night));
      group.add(g);
      return hoops;
    });
    return { mesh: group, update: (t) => spheres.forEach((hoops) => hoops.forEach((h, k) => { h.rotation.y = t * (0.16 + k * 0.07) * (k % 2 ? -1 : 1); })) };
  },
};

/** The shared materials multiply by vertex colour, so loose meshes need one. */
function white(geo) {
  return geo.setAttribute('color', new THREE.BufferAttribute(new Float32Array(geo.attributes.position.count * 3).fill(1), 3));
}
