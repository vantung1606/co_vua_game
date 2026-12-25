import * as THREE from 'three';
import { seeded, TAU } from '../kit.js';

/** Level of the ground under the arena, shared by every environment. */
export const GROUND = -0.12;
/** The ground stays flat and empty of anything tall out to here. */
export const FLAT = 27;

const SKY_VERT = `
  varying vec3 vDir;
  void main() {
    vDir = position;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }`;

const SKY_FRAG = `
  uniform vec3 uTop, uMid, uHorizon, uSun, uNebulaA, uNebulaB;
  uniform vec3 uSunDir;
  uniform float uTime, uStars, uNebula, uDisc;
  varying vec3 vDir;
  float hash(vec3 p) { p = fract(p * 0.3183 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
  float noise(vec3 x) {
    vec3 i = floor(x), f = fract(x);
    f = f * f * (3.0 - 2.0 * f);
    return mix(mix(mix(hash(i), hash(i + vec3(1,0,0)), f.x), mix(hash(i + vec3(0,1,0)), hash(i + vec3(1,1,0)), f.x), f.y),
               mix(mix(hash(i + vec3(0,0,1)), hash(i + vec3(1,0,1)), f.x), mix(hash(i + vec3(0,1,1)), hash(i + vec3(1,1,1)), f.x), f.y), f.z);
  }
  float fbm(vec3 p) { float a = 0.5, s = 0.0; for (int i = 0; i < 4; i++) { s += a * noise(p); p *= 2.1; a *= 0.5; } return s; }
  void main() {
    vec3 d = normalize(vDir);
    float h = d.y;
    vec3 col = mix(uHorizon, uMid, smoothstep(-0.02, 0.2, h));
    col = mix(col, uTop, smoothstep(0.12, 0.62, h));
    float s = max(dot(d, normalize(uSunDir)), 0.0);
    col += uSun * (pow(s, 10.0) * 0.32 + pow(s, 90.0) * 0.35 * uDisc);
    col = mix(col, uSun + 0.12, smoothstep(0.9975, 0.9985, s) * uDisc);
    #ifdef NIGHT
      if (uNebula > 0.0) {
        float band = exp(-pow(dot(d, normalize(vec3(0.5, 0.62, -0.42))) * 2.6, 2.0));
        float n = fbm(d * 3.2 + 4.0);
        float fine = fbm(d * 9.0 + 9.0);
        vec3 neb = mix(uNebulaA, uNebulaB, smoothstep(0.3, 0.7, fine));
        col += neb * band * smoothstep(0.3, 0.85, n + fine * 0.35) * uNebula;
      }
      for (int k = 0; k < 2; k++) {
        float scale = k == 0 ? 90.0 : 190.0;
        vec3 cell = floor(d * scale);
        float r = hash(cell + float(k) * 7.0);
        float lit = step(k == 0 ? 0.9945 : 0.992, r);
        float dist = length(fract(d * scale) - 0.5);
        float tw = 0.72 + 0.28 * sin(uTime * (1.0 + r * 3.0) + r * 90.0);
        col += lit * smoothstep(0.42, 0.0, dist) * tw * uStars * smoothstep(-0.05, 0.12, h + (1.0 - uDisc) * 0.4);
      }
    #endif
    gl_FragColor = vec4(col, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }`;

/** @param {{top:string, mid:string, horizon:string, sun?:string, sunDir?:number[], stars?:number, nebula?:number, nebulaA?:string, nebulaB?:string, disc?:number}} o */
export function skyDome(o) {
  const c = (v) => ({ value: new THREE.Color(v) });
  const material = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    defines: o.stars ? { NIGHT: '' } : {},
    uniforms: {
      uTop: c(o.top), uMid: c(o.mid), uHorizon: c(o.horizon), uSun: c(o.sun ?? '#fff2cf'),
      uNebulaA: c(o.nebulaA ?? '#6c5cd6'), uNebulaB: c(o.nebulaB ?? '#d678a8'),
      uSunDir: { value: new THREE.Vector3(...(o.sunDir ?? [0.55, 0.35, -0.75])) },
      uTime: { value: 0 }, uStars: { value: o.stars ?? 0 }, uNebula: { value: o.nebula ?? 0 }, uDisc: { value: o.disc ?? 1 },
    },
    vertexShader: SKY_VERT,
    fragmentShader: SKY_FRAG,
  });
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(270, 32, 24), material);
  mesh.renderOrder = -10;
  mesh.frustumCulled = false;
  return { mesh, update: (t) => { material.uniforms.uTime.value = t; } };
}

/** Smooth value noise for terrain, deterministic. */
export function terrainNoise(seed) {
  const h = (x, y) => {
    const n = Math.sin(x * 127.1 + y * 311.7 + seed * 17.3) * 43758.5453;
    return n - Math.floor(n);
  };
  const at = (x, y) => {
    const [xi, yi] = [Math.floor(x), Math.floor(y)];
    const f = (t) => t * t * (3 - 2 * t);
    const [u, v] = [f(x - xi), f(y - yi)];
    return THREE.MathUtils.lerp(THREE.MathUtils.lerp(h(xi, yi), h(xi + 1, yi), u), THREE.MathUtils.lerp(h(xi, yi + 1), h(xi + 1, yi + 1), u), v);
  };
  return (x, y, octaves = 4) => {
    let [sum, amp, f] = [0, 0.5, 1];
    for (let i = 0; i < octaves; i++) {
      sum += amp * at(x * f + i * 19, y * f - i * 7);
      amp *= 0.5;
      f *= 2.07;
    }
    return sum;
  };
}

/**
 * Radial ground mesh: dense near the horizon band, flat in the middle.
 * `height(x, z, r)` is added outside FLAT; `color(x, y, z, slope)` tints vertices.
 */
export function land({ height = () => 0, color = null, material, radius = 175, rings = 44, segments = 96, flat = FLAT, inner = 0 }) {
  const y = (x, z) => {
    const r = Math.hypot(x, z);
    return GROUND + height(x, z, r) * THREE.MathUtils.smoothstep(r, flat, flat + 14);
  };
  const pos = [];
  const uv = [];
  const idx = [];
  for (let i = 0; i <= rings; i++) {
    const t = i / rings;
    const r = inner + (radius - inner) * (t < 0.12 ? (t / 0.12) * (flat / radius) : flat / radius + (1 - flat / radius) * ((t - 0.12) / 0.88) ** 1.35);
    for (let j = 0; j <= segments; j++) {
      const a = (j / segments) * TAU;
      const x = Math.sin(a) * r;
      const z = Math.cos(a) * r;
      pos.push(x, y(x, z), z);
      uv.push(x, z);
      if (i < rings && j < segments) {
        const k = i * (segments + 1) + j;
        idx.push(k, k + segments + 1, k + 1, k + 1, k + segments + 1, k + segments + 2);
      }
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  const colors = new Float32Array(pos.length).fill(1);
  if (color) {
    const c = new THREE.Color();
    for (let i = 0; i < pos.length; i += 3) {
      c.set(color(pos[i], pos[i + 1], pos[i + 2], geo.attributes.normal.getY(i / 3))).toArray(colors, i);
    }
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  const mesh = new THREE.Mesh(geo, material);
  mesh.receiveShadow = true;
  return { mesh, y };
}

/**
 * Instanced props. Spots are ordered outside-in so `clear(radius)` can drop the
 * ones an arena floor would cover by shortening the instance count.
 * @param {{ x:number, z:number, y?:number, s?:number|number[], ry?:number, rx?:number, tint?:string }[]} spots
 */
export function scatter(geo, material, spots) {
  const list = [...spots].sort((a, b) => Math.hypot(b.x, b.z) - Math.hypot(a.x, a.z));
  const mesh = new THREE.InstancedMesh(geo, material, list.length);
  const o = new THREE.Object3D();
  const c = new THREE.Color();
  list.forEach((p, i) => {
    o.position.set(p.x, p.y ?? GROUND, p.z);
    o.rotation.set(p.rx ?? 0, p.ry ?? 0, p.rz ?? 0);
    const s = p.s ?? 1;
    if (Array.isArray(s)) o.scale.set(...s);
    else o.scale.setScalar(s);
    o.updateMatrix();
    mesh.setMatrixAt(i, o.matrix);
    mesh.setColorAt(i, c.set(p.tint ?? '#ffffff'));
  });
  mesh.computeBoundingSphere();
  mesh.userData.clear = (radius, share = 1) => {
    const keep = list.filter((p) => Math.hypot(p.x, p.z) >= radius).length;
    mesh.count = Math.round(keep * share);
  };
  mesh.userData.ground = true;
  return mesh;
}

/** Random spots in an annulus, denser toward the middle. */
export function annulus(count, rMin, rMax, seed, extra = () => ({})) {
  const rnd = seeded(seed);
  return Array.from({ length: count }, (_, i) => {
    const a = rnd() * TAU;
    const r = rMin + (rMax - rMin) * rnd() ** 0.8;
    const x = Math.sin(a) * r;
    const z = Math.cos(a) * r;
    return { x, z, ry: rnd() * TAU, ...extra(rnd, x, z, r, i) };
  });
}

/**
 * GPU particles in a box around the board. Everything moves in the vertex
 * shader. `kind`: drift (petals, snow, motes), rain, glow (fireflies).
 */
export function particles({ count, color, size = 30, box = [46, 14, 46], fall = 0.6, sway = 0.8, kind = 'drift', opacity = 0.9, seed = 5, floor = 0 }) {
  const rnd = seeded(seed);
  const pos = new Float32Array(count * 3);
  const seedAttr = new Float32Array(count);
  for (let i = 0; i < count; i++) {
    pos.set([(rnd() - 0.5) * box[0], rnd() * box[1], (rnd() - 0.5) * box[2]], i * 3);
    seedAttr[i] = rnd() * 60;
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('aSeed', new THREE.BufferAttribute(seedAttr, 1));
  const uniforms = { uTime: { value: 0 }, uColor: { value: new THREE.Color(color) }, uOpacity: { value: opacity } };
  const material = new THREE.ShaderMaterial({
    uniforms,
    transparent: true,
    depthWrite: false,
    blending: kind === 'glow' ? THREE.AdditiveBlending : THREE.NormalBlending,
    vertexShader: `
      attribute float aSeed;
      uniform float uTime;
      varying float vA;
      void main() {
        vec3 p = position;
        float k = 0.7 + fract(aSeed * 1.7) * 0.6;
        p.y = ${floor.toFixed(2)} + mod(p.y - uTime * ${fall.toFixed(3)} * k, ${box[1].toFixed(2)});
        p.x += sin(uTime * 0.7 * k + aSeed) * ${sway.toFixed(3)};
        p.z += cos(uTime * 0.6 * k + aSeed * 1.3) * ${sway.toFixed(3)};
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        gl_PointSize = clamp(${size.toFixed(1)} * k / -mv.z, 1.5, 26.0);
        vA = ${kind === 'glow' ? '0.35 + 0.65 * pow(0.5 + 0.5 * sin(uTime * 1.6 + aSeed * 3.0), 2.0)' : '1.0'};
        vA *= smoothstep(2.0, 5.0, -mv.z);
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: `
      uniform vec3 uColor;
      uniform float uOpacity;
      varying float vA;
      void main() {
        vec2 q = gl_PointCoord - 0.5;
        ${kind === 'rain' ? 'float a = smoothstep(0.07, 0.0, abs(q.x)) * smoothstep(0.5, 0.1, abs(q.y));' : 'float a = smoothstep(0.5, 0.12, length(q));'}
        gl_FragColor = vec4(uColor, a * vA * uOpacity);
        #include <colorspace_fragment>
      }`,
  });
  const points = new THREE.Points(geo, material);
  points.frustumCulled = false;
  points.renderOrder = 8;
  points.userData.particles = count;
  return { mesh: points, update: (t) => { uniforms.uTime.value = t; } };
}

/** Lambert-lit water with travelling glints; fades into the scene fog. */
export function water({ geometry, deep, shallow, glint = '#ffffff', scale = 0.35, speed = 1, opacity = 1 }) {
  const uniforms = THREE.UniformsUtils.merge([THREE.UniformsLib.fog, {
    uTime: { value: 0 }, uDeep: { value: new THREE.Color(deep) }, uShallow: { value: new THREE.Color(shallow) }, uGlint: { value: new THREE.Color(glint) }, uOpacity: { value: opacity },
  }]);
  const material = new THREE.ShaderMaterial({
    uniforms,
    fog: true,
    transparent: opacity < 1,
    vertexShader: `
      #include <fog_pars_vertex>
      uniform float uTime;
      varying vec3 vP;
      void main() {
        vec3 transformed = position;
        vP = position;
        transformed.y += sin(position.x * 0.16 + uTime * 0.9) * 0.10 + cos(position.z * 0.13 + uTime * 0.7) * 0.10;
        vec4 mvPosition = modelViewMatrix * vec4(transformed, 1.0);
        gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
      }`,
    fragmentShader: `
      #include <fog_pars_fragment>
      uniform vec3 uDeep, uShallow, uGlint;
      uniform float uTime, uOpacity;
      varying vec3 vP;
      void main() {
        vec2 p = vP.xz * ${scale.toFixed(3)};
        float t = uTime * ${speed.toFixed(2)};
        float a = sin(p.x * 1.7 + t + sin(p.y * 1.3 + t * 0.6) * 1.2);
        float b = sin(p.y * 2.1 - t * 0.8 + sin(p.x * 0.9 - t * 0.5) * 1.6);
        float c = sin((p.x + p.y) * 2.9 + t * 1.4);
        float w = (a + b) * 0.25 + 0.5;
        vec3 col = mix(uDeep, uShallow, w * 0.75);
        col = mix(col, uGlint, smoothstep(0.88, 1.0, w * 0.75 + c * 0.14 + 0.16) * 0.6);
        gl_FragColor = vec4(col, uOpacity);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        #include <fog_fragment>
      }`,
  });
  const mesh = new THREE.Mesh(geometry, material);
  return { mesh, update: (t) => { uniforms.uTime.value = t; } };
}

/** Falling sheet of water: streaks scroll down V. */
export function cascade(geometry, tintA = '#ffffff', tintB = '#8cc9dc') {
  const uniforms = { uTime: { value: 0 }, uA: { value: new THREE.Color(tintA) }, uB: { value: new THREE.Color(tintB) } };
  const material = new THREE.ShaderMaterial({
    uniforms, transparent: true, depthWrite: false, side: THREE.DoubleSide,
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `
      uniform float uTime; uniform vec3 uA, uB; varying vec2 vUv;
      float n(float x){ return fract(sin(x * 91.7) * 4375.5); }
      void main(){
        float col = floor(vUv.x * 26.0);
        float s = fract(vUv.y * (1.2 + n(col)) + uTime * (0.35 + n(col + 3.0) * 0.3) + n(col + 9.0));
        float streak = smoothstep(0.0, 0.5, s) * smoothstep(1.0, 0.5, s);
        float edge = smoothstep(0.0, 0.12, vUv.x) * smoothstep(1.0, 0.88, vUv.x);
        vec3 c = mix(uB, uA, 0.35 + streak * 0.65);
        gl_FragColor = vec4(c, edge * (0.62 + streak * 0.35));
        #include <colorspace_fragment>
      }`,
  });
  return { mesh: new THREE.Mesh(geometry, material), update: (t) => { uniforms.uTime.value = t; } };
}

/** Soft billboards for mist, cloud banks and glows. */
export function puffs(texture, spots, { color = '#ffffff', opacity = 0.5, additive = false } = {}) {
  const material = new THREE.SpriteMaterial({ map: texture, color, opacity, transparent: true, depthWrite: false, blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending });
  const group = new THREE.Group();
  for (const [x, y, z, w, h = w * 0.4] of spots) {
    const sprite = new THREE.Sprite(material);
    sprite.position.set(x, y, z);
    sprite.scale.set(w, h, 1);
    group.add(sprite);
  }
  return group;
}
