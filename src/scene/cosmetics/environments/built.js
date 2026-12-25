import * as THREE from 'three';
import { ball, box, cone, cyl, lathe, lit, paint, ring, rock, Sculpt, seeded, std, TAU, warp } from '../kit.js';
import { mineral } from '../surfaces.js';
import { annulus, GROUND, land, particles, scatter, terrainNoise } from './common.js';
import { cobble, ground, lam, model } from './nature.js';

const Q = TAU / 4;

export const palace = {
  sky: { top: '#3a3f78', mid: '#b56f86', horizon: '#ffc58a', sun: '#ffd9a0', sunDir: [0.35, 0.12, -0.9], stars: 0.45 },
  fog: ['#d99a86', 65, 200],
  light: { sun: ['#ffcf9a', 1.65], hemi: ['#c79ab8', '#6e4b48', 0.62], rim: ['#ff9f7a', 0.55], exposure: 0.98 },
  build(add) {
    add(land({ material: ground(cobble(61)), radius: 160, rings: 30 }).mesh);
    const s = new Sculpt({ groundShade: 0.62, shadeHeight: 7 });
    const onion = (r, y, x, z, slot = 'roof') => {
      s.add('wall', cyl(r * 0.86, r * 0.92, r * 0.8, 20), { at: [x, y + r * 0.4, z] });
      s.add(slot, lathe([[r * 0.88, 0], [r * 1.12, r * 0.5], [r * 0.9, r * 1.15], [r * 0.3, r * 1.75], [r * 0.06, r * 2.2], [0, r * 2.3]], 24, 22), { at: [x, y + r * 0.8, z] });
      s.add('gold', ball(r * 0.13, 10, 8), { at: [x, y + r * 3.2, z] }).add('gold', cone(r * 0.06, r * 0.7, 6), { at: [x, y + r * 3.55, z] });
    };
    const minaret = (x, z, h) => {
      s.add('wall', cyl(1.15, 1.6, h, 14), { at: [x, h / 2, z] });
      for (const k of [0.45, 0.72, 0.96]) s.add('trim', cyl(1.9, 1.45, 0.7, 14), { at: [x, h * k, z] });
      onion(1.35, h, x, z, 'gold');
    };
    const block = (a, r, w, h, d) => {
      const at = (dx, y, dz) => {
        const [x, z] = [dx, r + dz];
        return [Math.cos(a) * x + Math.sin(a) * z, y, -Math.sin(a) * x + Math.cos(a) * z];
      };
      s.add('wall', box(w, h, d), { at: at(0, h / 2, 0), rot: [0, a, 0] });
      s.add('trim', box(w + 1, 0.8, d + 1), { at: at(0, h, 0), rot: [0, a, 0] });
      const n = Math.floor(w / 3.4);
      for (let i = 0; i < n; i++) {
        const x = (i - (n - 1) / 2) * 3.4;
        for (let f = 0; f < Math.floor(h / 6); f++) {
          s.add('glow', box(1.3, 2.4, 0.2), { at: at(x, 2.6 + f * 5.6, -d / 2 - 0.02), rot: [0, a, 0] });
          s.add('glow', cyl(0.65, 0.65, 0.2, 14).rotateX(Q), { at: at(x, 3.8 + f * 5.6, -d / 2 - 0.02), rot: [0, a, 0] });
        }
        s.add('trim', box(0.7, 1.2, 0.7), { at: at(x, h + 1, -d / 2), rot: [0, a, 0] });
      }
      return at;
    };
    // Two main fronts face the players, wings close the sides.
    for (const a of [0, Math.PI]) {
      const at = block(a, 66, 44, 15, 16);
      const [cx, , cz] = at(0, 0, 2);
      onion(8, 15, cx, cz);
      for (const x of [-15, 15]) { const [px, , pz] = at(x, 0, 0); onion(3.9, 15, px, pz, x > 0 ? 'roof' : 'roof'); }
      for (const x of [-27, 27]) { const [px, , pz] = at(x, 0, -3); minaret(px, pz, 25); }
    }
    for (const a of [Q, -Q]) {
      const at = block(a, 62, 56, 9, 9);
      for (const x of [-20, 0, 20]) { const [px, , pz] = at(x, 0, 0); onion(3.6, 9, px, pz); }
    }
    for (const a of [0.8, 2.34, 3.94, 5.48]) minaret(Math.sin(a) * 58, Math.cos(a) * 58, 19);
    const glow = lit('#ffcf7a', '#ffab3d', 1.5);
    add(s.build({ wall: std('#e8cdb0', 0.85), trim: std('#f6e6cf', 0.8), roof: std('#2f7f8c', 0.38, 0.25), gold: std('#dca33e', 0.3, 0.9), glow }, { cast: false }));
    const lantern = model((m) => {
      m.add('m', cyl(0.07, 0.1, 1.5, 6), { at: [0, 0.75, 0], tint: '#6a4a35' });
      m.add('m', cyl(0.2, 0.14, 0.36, 6), { at: [0, 1.65, 0], tint: '#ffd98a' }).add('m', cone(0.27, 0.2, 6), { at: [0, 1.94, 0], tint: '#6a4a35' });
    }, { groundShade: 1 });
    add(scatter(lantern, lam({ emissive: '#7a4a18', emissiveIntensity: 0.5 }), Array.from({ length: 28 }, (_, i) => ({ x: Math.sin((i / 28) * TAU) * 29, z: Math.cos((i / 28) * TAU) * 29 }))));
    add(fireworks());
    add(particles({ count: 70, color: '#ffcf85', size: 40, box: [48, 10, 48], fall: -0.25, sway: 1, kind: 'glow', seed: 63 }));
  },
};

/** Distant shells bursting above the skyline; all motion on the GPU. */
function fireworks() {
  const shells = 7;
  const per = 60;
  const rnd = seeded(66);
  const pos = [];
  const dir = [];
  const info = [];
  const col = [];
  const palette = ['#ffd27a', '#ff8f7a', '#9fd8ff', '#f4b3ff'].map((c) => new THREE.Color(c));
  for (let i = 0; i < shells; i++) {
    const a = Math.PI + (rnd() - 0.5) * 3.4;
    const c = [Math.sin(a) * 125, 40 + rnd() * 20, Math.cos(a) * 125];
    for (let k = 0; k < per; k++) {
      const y = 1 - (2 * (k + 0.5)) / per;
      const r = Math.sqrt(1 - y * y);
      pos.push(...c);
      dir.push(Math.cos(k * 2.4) * r, y, Math.sin(k * 2.4) * r);
      info.push((i / shells) * 9 + rnd() * 0.05, 9 + rnd());
      palette[i % 4].toArray(col, col.length);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('aDir', new THREE.Float32BufferAttribute(dir, 3));
  geo.setAttribute('aInfo', new THREE.Float32BufferAttribute(info, 2));
  geo.setAttribute('aCol', new THREE.Float32BufferAttribute(col, 3));
  const uniforms = { uTime: { value: 0 } };
  const mesh = new THREE.Points(geo, new THREE.ShaderMaterial({
    uniforms, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: `attribute vec3 aDir; attribute vec2 aInfo; attribute vec3 aCol; uniform float uTime; varying vec4 vC;
      void main(){ float t = mod(uTime + aInfo.x, 9.0) / 2.6; float k = 1.0 - exp(-t * 3.0);
        vec3 p = position + aDir * k * aInfo.y * 1.3; p.y -= t * t * 5.0;
        vC = vec4(aCol, t < 1.0 ? pow(1.0 - t, 1.5) : 0.0);
        vec4 mv = modelViewMatrix * vec4(p, 1.0); gl_PointSize = t < 1.0 ? 420.0 / -mv.z : 0.0; gl_Position = projectionMatrix * mv; }`,
    fragmentShader: 'varying vec4 vC; void main(){ gl_FragColor = vec4(vC.rgb, vC.a * smoothstep(0.5, 0.0, length(gl_PointCoord - 0.5))); }',
  }));
  mesh.frustumCulled = false;
  return { mesh, update: (t) => { uniforms.uTime.value = t; } };
}

export const stars = {
  sky: { top: '#0b1030', mid: '#1c2a5e', horizon: '#4a5b96', sun: '#cfdcff', sunDir: [-0.5, 0.5, -0.65], stars: 1.4, nebula: 1.15, nebulaA: '#5a6fe0', nebulaB: '#c98ad6' },
  fog: ['#33437a', 60, 200],
  light: { sun: ['#c9d6ff', 1.55], hemi: ['#8c9fe0', '#2a3358', 0.75], rim: ['#b59cff', 0.6], exposure: 1.05 },
  build(add) {
    const noise = terrainNoise(71);
    // Salt pan: polygonal ridges on a glossy, sky-coloured floor.
    const salt = paint(512, (ctx, s) => {
      ctx.fillStyle = '#5d6fae';
      ctx.fillRect(0, 0, s, s);
      const n = 5;
      const u = s / n;
      const node = (i, j) => {
        const r = seeded(((i + n) % n) * 31 + ((j + n) % n) * 7 + 1);
        return [(i + 0.3 + r() * 0.4) * u, (j + 0.3 + r() * 0.4) * u];
      };
      for (const [w, c] of [[16, 'rgba(190,205,255,0.13)'], [5, 'rgba(225,233,255,0.5)'], [2, 'rgba(255,255,255,0.75)']]) {
        ctx.strokeStyle = c;
        ctx.lineWidth = w;
        for (let i = -1; i <= n; i++) for (let j = -1; j <= n; j++) {
          ctx.beginPath();
          ctx.moveTo(...node(i, j));
          ctx.lineTo(i + 1 >= n ? node(i + 1, j)[0] + s : node(i + 1, j)[0] + (i < 0 ? 0 : 0), node(i + 1, j)[1]);
          ctx.moveTo(...node(i, j));
          if ((i + j) % 2 === 0) ctx.lineTo(node(i, j + 1)[0], node(i, j + 1)[1] + (j + 1 >= n ? s : 0));
          ctx.stroke();
        }
      }
    }, { repeat: [0.075, 0.075] });
    add(land({ material: ground(salt, { roughness: 0.32, metalness: 0.25, envMapIntensity: 0.5 }), radius: 185, height: (x, z, r) => (r > 105 ? (noise(x * 0.03 + 7, z * 0.03 + 7) * 26 - 3) * THREE.MathUtils.smoothstep(r, 105, 150) : 0), color: (x, h) => (h > 1 ? '#56649c' : '#ffffff') }).mesh);
    const mound = model((m) => { m.add('m', cone(1, 1, 9), { at: [0, 0.4, 0] }); }, { groundShade: 0.8 });
    add(scatter(mound, lam(), annulus(60, 30, 80, 73, (rnd) => ({ s: [0.8 + rnd() * 1.5, 0.35 + rnd() * 0.7, 0.8 + rnd() * 1.5], tint: '#b9c6f2' }))));
    add(meteors());
    add(particles({ count: 110, color: '#c4d2ff', size: 34, box: [50, 9, 50], fall: -0.12, sway: 1.2, kind: 'glow', seed: 74 }));
  },
};

/** Shooting stars: thin quads that streak across the dome now and then. */
function meteors() {
  const group = new THREE.Group();
  const geo = new THREE.PlaneGeometry(26, 0.34).translate(-13, 0, 0);
  const items = [0, 1, 2].map((i) => {
    const material = new THREE.MeshBasicMaterial({ color: '#e9efff', transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false });
    const mesh = new THREE.Mesh(geo, material);
    group.add(mesh);
    return { mesh, material, offset: i * 4.3, yaw: 2.4 + i * 0.75 };
  });
  return {
    mesh: group,
    update(t) {
      for (const m of items) {
        const k = ((t + m.offset) % 13) / 1.3;
        m.mesh.visible = k < 1;
        if (k >= 1) continue;
        const a = m.yaw + k * 0.42;
        m.mesh.position.set(Math.sin(a) * 200, 105 - k * 38, Math.cos(a) * 200);
        m.mesh.lookAt(0, 0, 0);
        m.mesh.rotateZ(-0.42);
        m.material.opacity = Math.sin(k * Math.PI) * 0.9;
      }
    },
  };
}

export const city = {
  sky: { top: '#0a0f24', mid: '#1c2145', horizon: '#5a3a6e', sun: '#8f6fb0', sunDir: [0.4, 0.1, -0.9], disc: 0 },
  fog: ['#3a2f58', 45, 170],
  light: { sun: ['#b9cdf5', 1.35], hemi: ['#7f8fd0', '#3a2a4a', 0.8], rim: ['#ff6fae', 0.85], exposure: 1.05 },
  build(add) {
    const plaza = mineral('#3a4259', ['#2f364b', '#4a5470', '#333b52'], 81, [0.1, 0.1], 5000);
    add(land({ material: ground(plaza, { roughness: 0.35, metalness: 0.35, envMapIntensity: 0.45 }), radius: 165, rings: 26 }).mesh);
    const facade = (lights, seed) => paint(512, (ctx, s) => {
      const rnd = seeded(seed);
      ctx.fillStyle = '#04050a';
      ctx.fillRect(0, 0, s, s);
      for (let y = 6; y < s; y += 16) {
        const run = rnd();
        for (let x = 5; x < s; x += 13) {
          if (rnd() > (run > 0.8 ? 0.15 : 0.62)) {
            ctx.fillStyle = lights[Math.floor(rnd() * lights.length)];
            ctx.globalAlpha = 0.35 + rnd() * 0.65;
            ctx.fillRect(x, y, 8, 9);
          }
        }
      }
      ctx.globalAlpha = 1;
    });
    const rnd = seeded(82);
    // Towers share two facades; UVs are scaled per building so windows stay one size.
    const s = new Sculpt({ groundShade: 0.8, shadeHeight: 12, project: true });
    for (let i = 0; i < 92; i++) {
      const lane = i % 3;
      const a = (i / 92) * TAU + rnd() * 0.05;
      const r = [44, 66, 92][lane] + rnd() * 12;
      const h = (lane === 0 ? 8 + rnd() * 13 : 18 + rnd() * 34) * (Math.abs(Math.cos(a)) > 0.92 && lane === 0 ? 0.6 : 1);
      const [w, d] = [5 + rnd() * 5, 5 + rnd() * 5];
      const [x, z] = [Math.sin(a) * r, Math.cos(a) * r];
      const slot = i % 2 ? 'towerA' : 'towerB';
      s.add(slot, box(w, h, d), { at: [x, h / 2, z], rot: [0, a, 0] });
      if (rnd() > 0.4) s.add(slot, box(w * 0.6, h * 0.3, d * 0.6), { at: [x, h * 1.13, z], rot: [0, a, 0] });
      s.add(i % 4 < 2 ? 'cyan' : 'pink', box(w * 1.02, 0.22, d * 1.02), { at: [x, h, z], rot: [0, a, 0] });
      if (lane < 2 && rnd() > 0.45) {
        const k = i % 4 < 2 ? 'pink' : 'cyan';
        s.add(k, box(0.35, h * 0.55, 0.35), { at: [x - Math.sin(a) * d * 0.52 + Math.cos(a) * w * 0.4, h * 0.6, z - Math.cos(a) * d * 0.52 - Math.sin(a) * w * 0.4] });
      }
      if (rnd() > 0.7) s.add('dark', cyl(0.08, 0.16, 7, 5), { at: [x, h + 3, z] });
    }
    // Low sky-train ring around the plaza.
    for (let i = 0; i < 20; i++) { const a = (i / 20) * TAU; s.add('dark', box(0.7, 5, 1.2), { at: [Math.sin(a) * 37, 2.4, Math.cos(a) * 37], rot: [0, a, 0] }); }
    s.add('dark', ring(37, 0.5, 90, 6), { at: [0, 5, 0], rot: [Q, 0, 0] }).add('cyan', ring(36.4, 0.08, 90, 4), { at: [0, 5.1, 0], rot: [Q, 0, 0] });
    const tower = (lights, seed) => {
      const map = facade(lights, seed);
      map.wrapS = map.wrapT = THREE.RepeatWrapping;
      map.repeat.set(0.045, 0.045);
      return std('#2b3350', 0.4, 0.5, { emissive: '#ffffff', emissiveMap: map, emissiveIntensity: 1.5 });
    };
    add(s.build({
      towerA: tower(['#7fe8ff', '#bfe9ff', '#ffd9a0'], 83), towerB: tower(['#ffcf9a', '#ff9ec8', '#a5b8ff'], 84),
      cyan: lit('#4fe0f5', '#19c8e6', 2.2), pink: lit('#ff6fb0', '#ff2f8a', 2.2), dark: std('#20263b', 0.5, 0.6),
    }, { cast: false }));
    add(traffic());
    add(particles({ count: 420, color: '#a9c4ff', size: 150, box: [52, 20, 52], fall: 15, sway: 0.02, kind: 'rain', opacity: 0.34, seed: 86 }));
  },
};

/** Lanes of flying cars, one instanced mesh. */
function traffic() {
  const count = 54;
  const mesh = new THREE.InstancedMesh(new THREE.BoxGeometry(1.5, 0.34, 0.6), new THREE.MeshBasicMaterial({ color: '#ffffff' }), count);
  const o = new THREE.Object3D();
  const rnd = seeded(87);
  const cars = Array.from({ length: count }, (_, i) => ({ r: [56, 57.5, 80, 81.5][i % 4], y: [15, 15.8, 26, 26.8][i % 4], a: rnd() * TAU, v: (i % 2 ? -1 : 1) * (0.05 + rnd() * 0.03) }));
  cars.forEach((c, i) => mesh.setColorAt(i, new THREE.Color(c.v > 0 ? '#ffe9b8' : '#ff4b5e')));
  mesh.frustumCulled = false;
  return {
    mesh,
    update(t) {
      cars.forEach((c, i) => {
        const a = c.a + t * c.v;
        o.position.set(Math.sin(a) * c.r, c.y, Math.cos(a) * c.r);
        o.rotation.y = a;
        o.updateMatrix();
        mesh.setMatrixAt(i, o.matrix);
      });
      mesh.instanceMatrix.needsUpdate = true;
    },
  };
}

export const space = {
  sky: { top: '#07060f', mid: '#120d28', horizon: '#251640', sun: '#ffd9b0', sunDir: [0.75, 0.3, 0.4], stars: 1.7, nebula: 1.5, nebulaA: '#6a2fb8', nebulaB: '#e0705a', disc: 0 },
  fog: null,
  light: { sun: ['#ffe6cc', 1.75], hemi: ['#8a7ad0', '#2a1f40', 0.72], rim: ['#9f7bff', 0.8], exposure: 1.04 },
  build(add) {
    const crater = mineral('#8d8398', ['#75697f', '#a59bb0', '#665b72'], 91, [0.1, 0.1], 9000, 4);
    const noise = terrainNoise(92);
    // A shard of a moon: flat on top, broken underneath.
    const rim = (a) => 1 + 0.05 * Math.sin(a * 5) + 0.035 * Math.sin(a * 11 + 1);
    const top = land({ material: ground(crater), radius: 29.5, rings: 16, flat: 24, height: (x, z) => noise(x * 0.3, z * 0.3) * 1.6 - 0.6 }).mesh;
    warp(top.geometry, (v) => { const r = Math.hypot(v.x, v.z); if (r > 26) { const k = 1 + (rim(Math.atan2(v.x, v.z)) - 1) * ((r - 26) / 3.5); v.x *= k; v.z *= k; } });
    add(top);
    const s = new Sculpt({ groundShade: 1, project: true });
    s.add('stone', warp(lathe([[29.5, 0.3], [27, -3.5], [18, -9], [9, -17], [0, -22]], 64, 16), (v) => {
      const a = Math.atan2(v.x, v.z);
      const k = rim(a) * (1 + 0.07 * Math.sin(a * 9 + v.y * 0.5) * Math.min(1, -v.y / 4));
      v.x *= k;
      v.z *= k;
    }), { at: [0, GROUND - 0.3, 0] });
    add(s.build({ stone: std('#ffffff', 0.98, 0, { map: crater, envMapIntensity: 0.15 }) }, { cast: false }));
    const dish = model((m) => { m.add('m', ring(1, 0.24, 26, 8), { rot: [Q, 0, 0], scale: [1, 1, 0.5] }).add('m', cyl(0.9, 0.9, 0.05, 20), { tint: '#8a7d96' }); }, { groundShade: 0.8, shadeHeight: 0.2 });
    add(scatter(dish, lam(), annulus(34, 14, 26, 93, (rnd) => ({ y: GROUND - 0.06, s: 0.5 + rnd() * 1.3, tint: '#c9bfd6' }))));
    add(ringedPlanet());
    const belt = scatter(warp(rock(1, 1), (v) => { v.x *= 1.3; v.y *= 0.8; }), lam({ vertexColors: false }), annulus(260, 62, 130, 95, (rnd) => ({ y: -10 + (rnd() - 0.5) * 11, s: 0.4 + rnd() ** 3 * 3.4, rx: rnd() * 6, tint: ['#8d7f92', '#a7917f', '#6f6584'][Math.floor(rnd() * 3)] })));
    belt.userData.ground = false;
    add({ mesh: belt, update: (t) => { belt.rotation.y = t * 0.012; } });
    add(particles({ count: 90, color: '#d8c8ff', size: 24, box: [56, 14, 56], fall: 0.03, sway: 0.6, kind: 'glow', seed: 96 }));
  },
};

function ringedPlanet() {
  const group = new THREE.Group();
  const bands = paint(512, (ctx, s) => {
    const rnd = seeded(97);
    for (let y = 0; y < s; y += 6) {
      ctx.fillStyle = ['#e8b98a', '#d79a68', '#f0cfa4', '#c5835a', '#e0a878'][Math.floor(rnd() * 5)];
      ctx.fillRect(0, y, s, 7);
      ctx.globalAlpha = 0.22;
      ctx.fillStyle = '#fff1da';
      ctx.fillRect(0, y + rnd() * 4, s, 2);
      ctx.globalAlpha = 1;
    }
  });
  const planet = new THREE.Mesh(new THREE.SphereGeometry(30, 48, 32), new THREE.MeshStandardMaterial({ map: bands, roughness: 1, envMapIntensity: 0, fog: false }));
  const ringTex = paint(256, (ctx, s) => {
    const rnd = seeded(98);
    for (let x = 0; x < s; x++) {
      ctx.fillStyle = `rgba(240,214,184,${0.15 + rnd() * 0.65})`;
      if (x > 150 && x < 166) continue;
      ctx.fillRect(x, 0, 1, s);
    }
  });
  const geo = new THREE.RingGeometry(40, 66, 96, 1);
  const p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) geo.attributes.uv.setXY(i, (Math.hypot(p.getX(i), p.getY(i)) - 40) / 26, 0.5);
  const hoop = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map: ringTex, transparent: true, side: THREE.DoubleSide, depthWrite: false, fog: false, opacity: 0.85 }));
  hoop.rotation.x = Q + 0.1;
  group.add(planet, hoop);
  group.rotation.set(0.3, 0, 0.36);
  group.position.set(-88, 40, -165);
  const moon = new THREE.Mesh(new THREE.SphereGeometry(8, 28, 20), new THREE.MeshStandardMaterial({ color: '#8fa3c9', roughness: 1, envMapIntensity: 0, fog: false }));
  moon.position.set(135, 46, 95);
  const all = new THREE.Group();
  all.add(group, moon);
  return { mesh: all, update: (t) => { planet.rotation.y = t * 0.02; } };
}

