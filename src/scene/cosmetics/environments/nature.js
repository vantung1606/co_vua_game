import * as THREE from 'three';
import { createSoftParticleTexture } from '../../textures.js';
import { ball, box, cone, cyl, dome, lathe, rock, Sculpt, seeded, std, taper, TAU, warp } from '../kit.js';
import { masonry, mineral } from '../surfaces.js';
import { annulus, cascade, FLAT, GROUND, land, particles, puffs, scatter, terrainNoise, water } from './common.js';

const Q = TAU / 4;
const ground = (tex, extra = {}) => new THREE.MeshStandardMaterial({ map: tex, roughness: 0.96, vertexColors: true, envMapIntensity: 0.25, ...extra });
const lam = (extra = {}) => new THREE.MeshLambertMaterial({ vertexColors: true, ...extra });
/** Single merged geometry for instancing: one slot, tinted by part. */
const model = (fn, opts) => {
  const s = new Sculpt({ groundShade: 0.6, shadeHeight: 1.6, ...opts });
  fn(s);
  return s.geometries().get('m');
};
const blob = (r, squash = 0.85, detail = 1) => rock(r, detail).scale(1, squash, 1);
/** Leans normals toward the sky so thin foliage takes the light of the ground it grows from. */
const upward = (geo, k = 1) => {
  const n = geo.attributes.normal;
  const v = new THREE.Vector3();
  for (let i = 0; i < n.count; i++) {
    v.fromBufferAttribute(n, i).lerp(new THREE.Vector3(0, 1, 0), k).normalize();
    n.setXYZ(i, v.x, v.y, v.z);
  }
  return geo;
};
const grass = () => upward(model((s) => {
  for (let i = 0; i < 7; i++) s.add('m', cone(0.05, 0.34 + (i % 3) * 0.08, 3).translate(0, 0.17, 0), { at: [Math.sin(i * 2.4) * 0.1, 0, Math.cos(i * 2.4) * 0.1], rot: [Math.cos(i * 2.4) * 0.35, 0, -Math.sin(i * 2.4) * 0.35] });
}, { groundShade: 0.75, shadeHeight: 0.35 }));

export const garden = {
  sky: { top: '#5b8fd0', mid: '#a9cbe8', horizon: '#ffe3d6', sun: '#fff0d8', sunDir: [0.5, 0.45, -0.7] },
  fog: ['#f3ded8', 60, 190],
  light: { sun: ['#fff0dc', 1.85], hemi: ['#cfe2f7', '#5b7a45', 0.55], rim: ['#ffc9d4', 0.4], exposure: 0.98 },
  build(add) {
    const lawn = mineral('#7fae55', ['#92bf62', '#6a9a48', '#a3c974'], 3, [0.12, 0.12], 9000);
    add(land({ material: ground(lawn), height: (x, z, r) => Math.sin(x * 0.05) * Math.cos(z * 0.045) * 2.2 + (r > 90 ? (r - 90) * 0.16 : 0) }).mesh);
    // Knot garden: clipped box hedges in concentric quarters around the lawn.
    const hedge = new Sculpt({ groundShade: 0.55, shadeHeight: 1.1, project: true });
    for (const [r, h, n] of [[30, 1.1, 4], [37, 1.35, 8], [45, 1.7, 8]]) {
      for (let i = 0; i < n; i++) {
        const arc = (TAU / n) * 0.72;
        const steps = 9;
        for (let k = 0; k < steps; k++) {
          const a = (i / n) * TAU + TAU / n / 2 + (k / (steps - 1) - 0.5) * arc;
          hedge.add('leaf', box((r * arc) / steps + 0.25, h, 1.3), { at: [Math.sin(a) * r, GROUND + h / 2, Math.cos(a) * r], rot: [0, a, 0] });
        }
        for (const e of [-0.5, 0.5]) {
          const a = (i / n) * TAU + TAU / n / 2 + e * (arc + 0.03);
          hedge.add('leaf', ball(1.0, 14, 10), { at: [Math.sin(a) * r, GROUND + h + 0.55, Math.cos(a) * r] });
          hedge.add('leaf', box(1.6, h, 1.6), { at: [Math.sin(a) * r, GROUND + h / 2, Math.cos(a) * r], rot: [0, a, 0] });
        }
      }
    }
    add(hedge.build({ leaf: std('#ffffff', 0.95, 0, { map: mineral('#3f7a3a', ['#4f8f45', '#2f6330', '#5da04e'], 6, [0.6, 0.6], 12000), envMapIntensity: 0.2 }) }, { receive: true }));
    // Spiral topiary and pots on the axes, blossom trees behind.
    const topiary = model((s) => {
      s.add('m', lathe([[0.5, 0], [0.62, 0.5], [0.5, 0.56], [0, 0.56]], 14), { tint: '#d9b08a' });
      for (let i = 0; i < 4; i++) s.add('m', cone(0.85 - i * 0.17, 0.9, 12), { at: [0, 1.15 + i * 0.68, 0], tint: '#4c8b41' });
    });
    add(scatter(topiary, lam(), Array.from({ length: 16 }, (_, i) => ({ x: Math.sin((i / 16) * TAU) * 33.5, z: Math.cos((i / 16) * TAU) * 33.5, s: 1.15 }))));
    const tree = model((s) => {
      s.add('m', taper([[0, 0, 0], [0.12, 1.4, 0], [-0.1, 2.8, 0.1]], 0.34, 0.16, 8, 7), { tint: '#7a5a48' });
      [[0, 4.1, 0, 1.7], [1.2, 3.5, 0.3, 1.2], [-1.1, 3.6, -0.4, 1.25], [0.2, 3.5, 1.2, 1.15], [-0.2, 3.7, -1.2, 1.2], [0.3, 5.2, 0.1, 1.05]].forEach(([x, y, z, r]) => s.add('m', blob(r, 0.8), { at: [x, y, z], tint: '#ffffff' }));
    });
    add(scatter(tree, lam(), annulus(46, 52, 105, 21, (rnd) => ({ y: 0.4, s: 1.4 + rnd(), tint: ['#ffb0ca', '#ffd0dd', '#ff96b8', '#ffeef0'][Math.floor(rnd() * 4)] }))));
    // Flower beds between the hedges.
    const flower = model((s) => {
      s.add('m', cyl(0.02, 0.025, 0.3, 4), { at: [0, 0.15, 0], tint: '#5b8f43' });
      s.add('m', rock(0.12), { at: [0, 0.34, 0], scale: [1, 0.7, 1] });
    }, { groundShade: 0.8 });
    const colors = ['#e2557c', '#fff4dd', '#f2b13d', '#a678d6'];
    add(scatter(flower, lam(), annulus(1500, 31.5, 43.5, 31, (rnd, x, z, r) => ({ s: 1.3 + rnd() * 0.9, tint: colors[(Math.floor(Math.atan2(x, z) * 5) + (r > 37 ? 2 : 0) + 40) % 4] }))));
    add(scatter(grass(), lam(), annulus(1300, 11.8, 29, 32, (rnd) => ({ s: [1.3, 0.7 + rnd() * 0.5, 1.3], tint: rnd() > 0.5 ? '#9cce62' : '#83b953' }))));
    // Rotunda closing the main view.
    const rotunda = new Sculpt({ groundShade: 0.7, shadeHeight: 4 });
    for (const z of [-58, 58]) {
      const at = (dx, y, dz) => [dx, y + 0.6, z + dz];
      rotunda.add('stone', cyl(6, 6.6, 1, 32), { at: at(0, 0, 0) });
      for (let i = 0; i < 10; i++) rotunda.add('stone', cyl(0.36, 0.44, 6, 12), { at: at(Math.sin((i / 10) * TAU) * 5, 3.5, Math.cos((i / 10) * TAU) * 5) });
      rotunda.add('stone', cyl(5.8, 5.6, 0.7, 32), { at: at(0, 6.8, 0) }).add('roof', dome(5.4, 32, 12), { at: at(0, 7.1, 0), scale: [1, 0.8, 1] }).add('stone', ball(0.5), { at: at(0, 11.7, 0) });
    }
    add(rotunda.build({ stone: std('#f4ead9', 0.7), roof: std('#7fb3a8', 0.5, 0.2) }));
    add(particles({ count: 220, color: '#ffd1de', size: 46, box: [50, 13, 50], fall: 0.55, sway: 1.6, seed: 4 }));
  },
};

export const forest = {
  sky: { top: '#4a6b62', mid: '#83a68f', horizon: '#c9d8b4', sun: '#f7f3c8', sunDir: [0.4, 0.6, -0.6], disc: 0 },
  fog: ['#9db79a', 26, 105],
  light: { sun: ['#f6f0c2', 1.45], hemi: ['#b9d6bd', '#2d3d2b', 0.62], rim: ['#9fe0c0', 0.38], exposure: 0.94 },
  build(add) {
    const noise = terrainNoise(5);
    const { mesh, y } = land({
      material: ground(mineral('#4f6238', ['#3d4d2b', '#66783f', '#5b4a32'], 11, [0.14, 0.14], 12000)),
      height: (x, z) => noise(x * 0.05 + 9, z * 0.05 + 9) * 7 - 1.5, radius: 130,
    });
    add(mesh);
    const mossy = mineral('#5d4a37', ['#46372a', '#735d45', '#5f7038'], 12, [0.35, 0.12], 9000, 24, 'rgba(24,16,9,0.6)');
    // Buttressed giants, wide as a house; crowns are out of sight above.
    const giant = model((s) => {
      s.add('m', warp(lathe([[4.6, 0], [2.7, 1.8], [2.1, 5], [1.8, 14], [1.6, 34]], 22, 26), (v) => {
        const a = Math.atan2(v.x, v.z);
        const k = 1 + (0.24 * Math.max(0, 1 - v.y / 7) + 0.05) * Math.cos(a * 6) + 0.05 * Math.sin(a * 13 + v.y * 0.5);
        v.x *= k;
        v.z *= k;
      }));
      for (let i = 0; i < 6; i++) s.add('m', taper([[0, 0.5, 2.6], [0.4, 0.8, 5], [0.1, -0.4, 8]], 0.8, 0.15, 10, 7).rotateY((i / 6) * TAU + 0.4));
      for (let i = 0; i < 5; i++) s.add('m', taper([[0, 15 + i * 2.6, 1], [0, 17 + i * 2.6, 5], [0.8, 20 + i * 2.6, 9]], 0.7, 0.12, 8, 6).rotateY(i * 2.1));
    }, { groundShade: 0.55, shadeHeight: 6 });
    const trunkMat = new THREE.MeshStandardMaterial({ map: mossy, roughness: 0.98, vertexColors: true, envMapIntensity: 0.15 });
    add(scatter(giant, trunkMat, annulus(34, 33, 84, 14, (rnd, x, z) => ({ y: y(x, z) - 0.6, s: 0.72 + rnd() * 0.6, tint: rnd() > 0.5 ? '#ffffff' : '#d6e0c2' }))));
    const canopy = model((s) => {
      for (let i = 0; i < 9; i++) s.add('m', blob(3.6 + (i % 3), 0.6), { at: [Math.sin(i * 2.4) * (2 + i * 0.8), (i % 4) * 1.6, Math.cos(i * 2.4) * (2 + i * 0.8)] });
    }, { groundShade: 0.7, shadeHeight: 3 });
    add(scatter(canopy, lam(), annulus(52, 40, 88, 15, (rnd) => ({ y: 19 + rnd() * 9, s: 0.9 + rnd() * 0.6, tint: ['#5d8a45', '#76a24f', '#4a7440'][Math.floor(rnd() * 3)] }))));
    const fern = upward(model((s) => {
      for (let i = 0; i < 7; i++) s.add('m', taper([[0, 0, 0], [0, 0.55, 0.45], [0, 0.45, 1.1], [0, 0.12, 1.5]], 0.11, 0.01, 7, 3).scale(2, 1, 1).rotateY((i / 7) * TAU));
    }), 0.8);
    add(scatter(fern, lam({ side: THREE.DoubleSide }), annulus(240, 24, 56, 16, (rnd, x, z) => ({ y: y(x, z), s: 0.9 + rnd() * 1.1, tint: rnd() > 0.5 ? '#6f9a45' : '#8cb556' }))));
    add(scatter(grass(), lam(), annulus(1200, 11.8, 32, 17, (rnd, x, z) => ({ y: y(x, z), s: [1.4, 0.8 + rnd() * 0.6, 1.4], tint: rnd() > 0.6 ? '#7ea04a' : '#5f8240' }))));
    const soft = createSoftParticleTexture();
    add(puffs(soft, Array.from({ length: 16 }, (_, i) => [Math.sin(i * 0.41) * (34 + (i % 4) * 8), 2.6 + (i % 3), Math.cos(i * 0.41) * (34 + (i % 4) * 8), 26, 8]), { color: '#d5e6cf', opacity: 0.22 }));
    add(particles({ count: 130, color: '#ffe98a', size: 62, box: [44, 6, 44], fall: 0.05, sway: 1.5, kind: 'glow', seed: 18, floor: 0.2 }));
  },
};

export const snow = {
  sky: { top: '#3f78b5', mid: '#9cc4e2', horizon: '#eef4f8', sun: '#fff6e2', sunDir: [-0.6, 0.4, -0.6] },
  fog: ['#dfeaf2', 60, 210],
  light: { sun: ['#fff4e4', 1.9], hemi: ['#d3e7f8', '#8fa6b8', 0.62], rim: ['#a9d4ff', 0.5], exposure: 0.9 },
  build(add) {
    const noise = terrainNoise(8);
    const ridge = (x, z) => 1 - Math.abs(noise(x * 0.022 + 50, z * 0.022 + 50, 5) * 2 - 1);
    const { mesh, y } = land({
      material: ground(mineral('#f2f7fb', ['#ffffff', '#dfeaf2', '#e9f1f7'], 21, [0.1, 0.1], 5000)),
      radius: 185, rings: 60, segments: 144,
      height: (x, z, r) => noise(x * 0.06, z * 0.06) * 3 - 0.8 + THREE.MathUtils.smoothstep(r, 52, 130) * (ridge(x, z) ** 2.2 * 88 + 6),
      color: (x, h, z, up) => (up < 0.7 + noise(x * 0.2, z * 0.2) * 0.12 && h > 8 ? (up < 0.6 ? '#5d6c7b' : '#8796a3') : '#ffffff'),
    });
    add(mesh);
    const pine = model((s) => {
      s.add('m', cyl(0.14, 0.2, 0.9, 6), { at: [0, 0.4, 0], tint: '#5b4636' });
      for (let i = 0; i < 4; i++) {
        s.add('m', cone(1.35 - i * 0.28, 1.35, 8), { at: [0, 1.25 + i * 0.82, 0], rot: [0, i, 0], tint: '#3b6152', flat: true });
        s.add('m', cone(1.12 - i * 0.24, 0.8, 8), { at: [0, 1.56 + i * 0.82, 0], rot: [0, i, 0], tint: '#f4f9fc', flat: true });
      }
    }, { groundShade: 0.7 });
    add(scatter(pine, lam(), annulus(250, 30, 92, 23, (rnd, x, z) => ({ y: y(x, z) - 0.1, s: 1.1 + rnd() * 1.5 }))));
    add(scatter(rock(1, 1), lam({ vertexColors: false }), annulus(46, 28.5, 70, 24, (rnd, x, z) => ({ y: y(x, z), s: [0.8 + rnd() * 1.6, 0.5 + rnd(), 0.8 + rnd() * 1.4], tint: rnd() > 0.5 ? '#8494a1' : '#e6eef4' }))));
    add(scatter(ball(1, 14, 8), lam({ vertexColors: false, emissive: '#8b949b' }), annulus(70, 13, 30, 25, (rnd) => ({ y: GROUND - 0.06, s: [1.2 + rnd() * 1.8, 0.24 + rnd() * 0.14, 0.9 + rnd()], tint: '#fbfdff' }))));
    add(particles({ count: 520, color: '#ffffff', size: 34, box: [54, 17, 54], fall: 1.1, sway: 0.9, seed: 26 }));
  },
};

export const ocean = {
  sky: { top: '#1f6fbf', mid: '#74b7e6', horizon: '#e9f3ea', sun: '#fff3cf', sunDir: [0.6, 0.38, -0.7] },
  fog: ['#d5e8ea', 75, 230],
  light: { sun: ['#fff1cf', 2.0], hemi: ['#c5e5fb', '#b09a6c', 0.58], rim: ['#8fe0f0', 0.42], exposure: 0.92 },
  build(add) {
    const noise = terrainNoise(31);
    const { mesh, y } = land({
      material: ground(mineral('#ecd9a6', ['#f5e7bf', '#dcc48a', '#e6d09a'], 32, [0.12, 0.12], 14000)),
      radius: 60, rings: 30,
      height: (x, z, r) => -((Math.max(0, r - FLAT) / 9) ** 1.4) * 1.0 + noise(x * 0.12, z * 0.12) * 0.7,
      color: (x, h) => (h < -0.75 ? '#b99f6e' : '#ffffff'),
    });
    add(mesh);
    const sea = new THREE.RingGeometry(24, 260, 110, 34).rotateX(-Q);
    const surface = water({ geometry: sea, deep: '#2382a3', shallow: '#4fb9c4', glint: '#f2fffb', scale: 0.3, speed: 1.1 });
    surface.mesh.position.y = GROUND - 0.95;
    add(surface);
    // Lagoon band where the beach shelves off.
    const lagoon = water({ geometry: new THREE.RingGeometry(29, 41, 96, 6).rotateX(-Q), deep: '#4cc3c4', shallow: '#a5ebdd', scale: 0.6, opacity: 0.55 });
    lagoon.mesh.position.y = GROUND - 0.8;
    add(lagoon);
    const palm = model((s) => {
      s.add('m', taper([[0, 0, 0], [0.5, 2.2, 0], [1.2, 4.3, 0], [2.3, 6.2, 0]], 0.3, 0.17, 14, 8), { tint: '#a98458' });
      for (let i = 0; i < 9; i++) {
        const a = (i / 9) * TAU;
        const bent = taper([[0, 0, 0], [0, 0.65, 1.1], [0, 0.35, 2.3], [0, -0.75, 3.3]], 0.17, 0.02, 9, 4).scale(2.1, 0.6, 1);
        s.add('m', bent, { at: [2.3, 6.15, 0], rot: [0, a, 0], tint: i % 2 ? '#5fa544' : '#4b8f3c' });
      }
      [0, 2, 4].forEach((a) => s.add('m', ball(0.2, 8, 6), { at: [2.3 + Math.sin(a) * 0.25, 5.95, Math.cos(a) * 0.25], tint: '#7a5230' }));
    }, { groundShade: 0.75, shadeHeight: 2 });
    add(scatter(palm, lam(), [0.4, 0.62, 1.1, 1.95, 2.2, 2.55, 3.6, 3.85, 4.3, 5.1, 5.35, 5.9].map((a, i) => {
      const r = 24.5 + (i % 3) * 1.7;
      const [x, z] = [Math.sin(a) * r, Math.cos(a) * r];
      return { x, z, y: y(x, z) - 0.1, ry: a - Q + (i % 2) * 0.7, s: 0.95 + (i % 4) * 0.13 };
    })));
    const stack = model((s) => {
      s.add('m', warp(rock(1, 3), (v) => { const k = 1 + 0.2 * Math.sin(v.x * 5 + v.y * 3) * Math.cos(v.z * 4); v.x *= k; v.z *= k; v.y *= 1.4; }), {});
      s.add('m', blob(0.8, 0.4), { at: [0, 1.25, 0], tint: '#6f9d4e' });
    }, { groundShade: 0.6, shadeHeight: 1 });
    add(scatter(stack, lam(), annulus(26, 48, 150, 34, (rnd) => ({ y: -1.4, s: [2 + rnd() * 6, 2 + rnd() * 9, 2 + rnd() * 6], tint: '#b39d84' }))));
    add(scatter(rock(1, 1), lam({ vertexColors: false }), annulus(26, 26, 37, 35, (rnd, x, z) => ({ y: y(x, z), s: [0.5 + rnd(), 0.35 + rnd() * 0.5, 0.5 + rnd() * 0.8], tint: '#a08f7a' }))));
    add(puffs(createSoftParticleTexture(), Array.from({ length: 12 }, (_, i) => [Math.sin(i * 0.9) * 150, 24 + (i % 4) * 9, Math.cos(i * 0.9) * 150, 80, 20]), { opacity: 0.6 }));
  },
};

export const waterfall = {
  sky: { top: '#3f7fc0', mid: '#97c5e2', horizon: '#dcebdd', sun: '#fff4d6', sunDir: [0.3, 0.6, 0.7] },
  fog: ['#c9dfdb', 48, 165],
  light: { sun: ['#fff3d6', 1.75], hemi: ['#c6e4f2', '#3f5c3a', 0.6], rim: ['#a6e6f2', 0.45], exposure: 0.95 },
  build(add) {
    const noise = terrainNoise(41);
    const { mesh, y } = land({
      material: ground(mineral('#6d9a4c', ['#7fae58', '#567f3c', '#8cb765'], 42, [0.12, 0.12], 10000)),
      radius: 120, height: (x, z, r) => (r < 44 ? -1.9 : -1.9 + (r - 44) * 0.3) + noise(x * 0.09, z * 0.09) * 1.2,
      color: (x, h) => (h < -0.7 ? '#a9a184' : '#ffffff'),
    });
    add(mesh);
    const pool = water({ geometry: new THREE.RingGeometry(26, 66, 100, 10).rotateX(-Q), deep: '#3f979c', shallow: '#86cfc8', scale: 0.55 });
    pool.mesh.position.y = GROUND - 0.55;
    add(pool);
    // Terraced gorge wall: stacked strata with a notch at every fall.
    const falls = [-2.35, -1.15, 0, 1.15, 2.35].map((a) => a + Math.PI);
    const near = (a) => Math.min(...falls.map((f) => Math.abs(((a - f + Math.PI * 3) % TAU) - Math.PI)));
    const cliff = new Sculpt({ groundShade: 0.6, shadeHeight: 9, project: true });
    const rnd = seeded(44);
    for (let i = 0; i < 74; i++) {
      const a = (i / 74) * TAU;
      const notch = near(a) < 0.085;
      const layers = notch ? 3 : 4 + Math.floor(rnd() * 2);
      for (let k = 0; k < layers; k++) {
        const r = 53 + k * 2.6 + rnd() * 2.2 + (notch ? 2.6 : 0);
        const h = 6.4 + rnd() * 1.6;
        cliff.add('stone', rock(1, 1), { at: [Math.sin(a) * r, k * 5.4 + 1.2, Math.cos(a) * r], rot: [rnd() * 0.3, a + rnd() * 0.5, rnd() * 0.3], scale: [4 + rnd() * 1.4, h * 0.62, 3.6], flat: true });
        if (!notch && rnd() > 0.35) cliff.add('moss', blob(1, 0.45), { at: [Math.sin(a) * (r - 1), k * 5.4 + 4.6, Math.cos(a) * (r - 1)], scale: [3.1, 2.2, 2.4] });
      }
    }
    add(cliff.build({
      stone: std('#ffffff', 0.95, 0, { map: mineral('#8a8272', ['#75705f', '#9d9582', '#6b7358'], 45, [0.12, 0.12], 8000, 14), envMapIntensity: 0.2 }),
      moss: std('#6f9d49', 0.95),
    }, { cast: false }));
    const soft = createSoftParticleTexture();
    const mist = [];
    for (const a of falls) {
      const sheet = cascade(new THREE.CylinderGeometry(54.6, 53.4, 17.5, 10, 8, true, a - 0.052, 0.104));
      sheet.mesh.position.y = 8;
      add(sheet);
      for (let k = 0; k < 3; k++) mist.push([Math.sin(a + (k - 1) * 0.05) * 51, 1.2 + k * 0.5, Math.cos(a + (k - 1) * 0.05) * 51, 13, 6]);
    }
    add(puffs(soft, mist, { opacity: 0.5 }));
    const bush = model((s) => { [[0, 0.5, 0, 0.9], [0.8, 0.4, 0.2, 0.6], [-0.6, 0.35, 0.5, 0.65]].forEach(([x, h, z, r]) => s.add('m', blob(r, 0.8), { at: [x, h, z] })); });
    add(scatter(bush, lam(), annulus(80, 24, 30, 46, (r2, x, z) => ({ y: y(x, z), s: 0.7 + r2() * 0.7, tint: ['#5f9444', '#79ad50', '#4c7f3e'][Math.floor(r2() * 3)] }))));
    add(scatter(rock(1, 1), lam({ vertexColors: false }), annulus(60, 28, 48, 47, (r2) => ({ y: -0.8, s: [0.6 + r2() * 1.7, 0.6 + r2() * 1.1, 0.6 + r2() * 1.5], tint: r2() > 0.4 ? '#8b8574' : '#6f8053' }))));
    add(scatter(grass(), lam(), annulus(1100, 11.8, 27, 48, (r2, x, z) => ({ y: y(x, z), s: [1.4, 0.8 + r2() * 0.6, 1.4], tint: r2() > 0.5 ? '#8fc45c' : '#76ad4e' }))));
    add(particles({ count: 130, color: '#eafaff', size: 26, box: [60, 12, 60], fall: 0.25, sway: 1.4, opacity: 0.6, seed: 49 }));
  },
};

export const isles = {
  sky: { top: '#4f8fd6', mid: '#86bdec', horizon: '#dcedf8', sun: '#fff0cc', sunDir: [0.6, 0.3, -0.7] },
  fog: ['#e8eff2', 70, 240],
  light: { sun: ['#fff0d2', 1.9], hemi: ['#cfe6fa', '#7f9a5e', 0.58], rim: ['#ffdcae', 0.4], exposure: 0.95 },
  build(add) {
    const turf = ground(mineral('#86b85a', ['#97c868', '#6f9f4a', '#a6d077'], 51, [0.12, 0.12], 10000));
    const stone = std('#ffffff', 0.95, 0, { map: mineral('#93836e', ['#7c6d5a', '#a99a84', '#6d6656'], 52, [0.14, 0.14], 8000, 12), envMapIntensity: 0.2 });
    const underside = (r, depth, seed) => warp(lathe([[r, 0], [r * 0.86, -depth * 0.2], [r * 0.6, -depth * 0.42], [r * 0.4, -depth * 0.72], [0, -depth]], 18, 7), (v) => {
      const a = Math.atan2(v.x, v.z);
      const k = 1 + 0.12 * Math.sin(a * 5 + seed) + 0.08 * Math.sin(a * 9 + v.y);
      v.x *= k;
      v.z *= k;
    });
    const top = new THREE.Mesh(new THREE.CylinderGeometry(28.4, 28, 0.8, 72), turf);
    const uv = top.geometry.attributes.uv;
    const p = top.geometry.attributes.position;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, p.getX(i), p.getZ(i));
    top.geometry.setAttribute('color', new THREE.BufferAttribute(new Float32Array(p.count * 3).fill(1), 3));
    top.position.y = GROUND - 0.4;
    top.receiveShadow = true;
    add(top);
    const base = new Sculpt({ groundShade: 1, project: true });
    base.add('stone', warp(lathe([[28, 0], [25, -5], [16, -13], [7, -23], [0, -30]], 40, 14), (v) => {
      const a = Math.atan2(v.x, v.z);
      const k = 1 + (0.06 * Math.sin(a * 7 + v.y * 0.2) + 0.05 * Math.sin(a * 13)) * Math.min(1, -v.y / 3);
      v.x *= k;
      v.z *= k;
    }), { at: [0, GROUND - 0.5, 0] });
    add(base.build({ stone }, { cast: false }));
    // Neighbouring islands: one model, many sizes, each bobbing on its own clock.
    const islet = new Sculpt({ groundShade: 1, project: false });
    islet.add('m', underside(1, 1.5, 1), { tint: '#94846f', flat: true });
    islet.add('m', blob(1, 0.16, 2), { tint: '#84b858' });
    for (let i = 0; i < 5; i++) {
      const [x, z] = [Math.sin(i * 2.4) * 0.55, Math.cos(i * 2.4) * 0.55];
      islet.add('m', cyl(0.02, 0.03, 0.3, 5), { at: [x, 0.25, z], tint: '#7a5b40' });
      islet.add('m', cone(0.15, 0.42, 7), { at: [x, 0.5, z], tint: i % 2 ? '#5a9350' : '#6fa857' });
    }
    const shape = islet.geometries().get('m');
    const rnd = seeded(54);
    const groups = [0, 1, 2].map((g) => {
      const mesh = scatter(shape.clone(), lam(), Array.from({ length: 13 }, (_, i) => {
        const a = ((i + g / 3) / 13) * TAU + rnd() * 0.2;
        const r = 48 + rnd() * 92;
        return { x: Math.sin(a) * r, z: Math.cos(a) * r, y: -13 + rnd() * 36, s: 3.4 + rnd() * 7.5, ry: rnd() * 6 };
      }));
      mesh.userData.ground = false;
      return mesh;
    });
    shape.dispose();
    groups.forEach((mesh, g) => add({ mesh, update: (t) => { mesh.position.y = Math.sin(t * 0.35 + g * 2.1) * 0.9; } }));
    add(scatter(grass(), lam(), annulus(1300, 11.8, 27.6, 55, (r2) => ({ s: [1.4, 0.8 + r2() * 0.7, 1.4], tint: r2() > 0.5 ? '#a5d56c' : '#87bd57' }))));
    const soft = createSoftParticleTexture();
    const bank = [];
    for (let i = 0; i < 46; i++) {
      const a = i * 2.399;
      const r = 32 + i * 3.1;
      bank.push([Math.sin(a) * r, -27 + (i % 5) * 2, Math.cos(a) * r, 74, 24]);
    }
    add(puffs(soft, bank, { opacity: 0.82 }));
    add(puffs(soft, Array.from({ length: 6 }, (_, i) => [Math.sin(i * 1.3) * 170, 42 + (i % 3) * 12, Math.cos(i * 1.3) * 150, 78, 19]), { opacity: 0.6 }));
    add(particles({ count: 80, color: '#fffbe0', size: 24, box: [48, 9, 48], fall: -0.12, sway: 1.4, opacity: 0.7, seed: 57 }));
  },
};

export const cobble = (seed) => masonry('#cbb79a', '#9a8768', ['#b7a07f', '#dccbb0'], seed, [0.22, 0.22]);
export { ground, lam, model };
