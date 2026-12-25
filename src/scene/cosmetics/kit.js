import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

export const TAU = Math.PI * 2;

/** Small deterministic PRNG: scenery looks the same on every visit, in thumbnails and in tests. */
export function seeded(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ---- Geometry shorthands (all centred on the Y axis unless noted) ----
export const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);
export const cyl = (rTop, rBottom, h, seg = 20, open = false) => new THREE.CylinderGeometry(rTop, rBottom, h, seg, 1, open);
export const cone = (r, h, seg = 16) => new THREE.ConeGeometry(r, h, seg);
export const ball = (r, w = 20, h = 14) => new THREE.SphereGeometry(r, w, h);
export const dome = (r, w = 20, h = 8) => new THREE.SphereGeometry(r, w, h, 0, TAU, 0, Math.PI / 2);
export const ring = (r, tube, seg = 28, tubeSeg = 8, arc = TAU) => new THREE.TorusGeometry(r, tube, tubeSeg, seg, arc);
export const gem = (r, detail = 0) => new THREE.OctahedronGeometry(r, detail);
export const rock = (r, detail = 0) => new THREE.IcosahedronGeometry(r, detail);

/** Turned profile from [radius, y] pairs. `smooth` runs a spline through the points. */
export function lathe(points, seg = 28, smooth = 0) {
  let pts = points.map(([x, y]) => new THREE.Vector2(Math.max(0, x), y));
  if (smooth) pts = new THREE.SplineCurve(pts).getPoints(smooth).map((p) => new THREE.Vector2(Math.max(0, p.x), p.y));
  return new THREE.LatheGeometry(pts, seg);
}

export function outline(points, smooth = 0) {
  const pts = points.map(([x, y]) => new THREE.Vector2(x, y));
  if (!smooth) return new THREE.Shape(pts);
  const closed = new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(p.x, p.y, 0)), true, 'catmullrom', 0.5);
  return new THREE.Shape(closed.getPoints(smooth).map((p) => new THREE.Vector2(p.x, p.y)));
}

/** Extruded outline, centred on Z. */
export function slab(shape, depth, bevel = 0.03, bevelSegments = 2) {
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth, bevelEnabled: bevel > 0, bevelSize: bevel, bevelThickness: bevel, bevelSegments, curveSegments: 10, steps: 1,
  });
  return geo.translate(0, 0, -depth / 2);
}

export function tube(points, radius, seg = 20, radial = 6) {
  const curve = new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p)));
  return new THREE.TubeGeometry(curve, seg, radius, radial, false);
}

/** Tube that narrows to a tip: horns, roots, antlers, tentacles. */
export function taper(points, r0, r1 = 0.004, seg = 16, radial = 7) {
  const geo = tube(points, 1, seg, radial);
  const curve = new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p)));
  const pos = geo.attributes.position;
  const centre = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    const t = Math.floor(i / (radial + 1)) / seg;
    curve.getPointAt(t, centre);
    const r = THREE.MathUtils.lerp(r0, r1, t);
    pos.setXYZ(i, centre.x + (pos.getX(i) - centre.x) * r, centre.y + (pos.getY(i) - centre.y) * r, centre.z + (pos.getZ(i) - centre.z) * r);
  }
  geo.computeVertexNormals();
  return geo;
}

/** Displace every vertex; `fn` mutates and may read a Vector3. */
export function warp(geo, fn) {
  const pos = geo.attributes.position;
  const v = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);
    fn(v, i);
    pos.setXYZ(i, v.x, v.y, v.z);
  }
  geo.computeVertexNormals();
  return geo;
}

const M = new THREE.Matrix4();
const Q = new THREE.Quaternion();
const E = new THREE.Euler();

export function place(geo, { at = [0, 0, 0], rot = [0, 0, 0], scale = 1 } = {}) {
  const s = Array.isArray(scale) ? scale : [scale, scale, scale];
  M.compose(new THREE.Vector3(...at), Q.setFromEuler(E.set(...rot)), new THREE.Vector3(...s));
  return geo.applyMatrix4(M);
}

/** Box projection: every triangle takes its UVs, in world units, from the axis it faces most. */
function boxProject(geo) {
  const { position, normal } = geo.attributes;
  const uv = new Float32Array(position.count * 2);
  for (let i = 0; i < position.count; i += 3) {
    const nx = Math.abs(normal.getX(i) + normal.getX(i + 1) + normal.getX(i + 2));
    const ny = Math.abs(normal.getY(i) + normal.getY(i + 1) + normal.getY(i + 2));
    const nz = Math.abs(normal.getZ(i) + normal.getZ(i + 1) + normal.getZ(i + 2));
    for (let k = i; k < i + 3; k++) {
      const [x, y, z] = [position.getX(k), position.getY(k), position.getZ(k)];
      uv.set(ny >= nx && ny >= nz ? [x, z] : nx > nz ? [z, y] : [x, y], k * 2);
    }
  }
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
}

/**
 * Collects shapes per material slot and merges each slot into one mesh, so a
 * detailed model costs one draw call per material. Shading is baked into vertex
 * colours: contact darkness near the ground and under overhangs.
 */
export class Sculpt {
  constructor({ groundShade = 0.5, shadeHeight = 0.7, project = false } = {}) {
    this.project = project; // texture by world position instead of the primitive's own UVs
    this.slots = new Map();
    this.groundShade = groundShade;
    this.shadeHeight = shadeHeight;
  }

  /** @param {{at?: number[], rot?: number[], scale?: number|number[], flat?: boolean, tint?: string}} [opts] */
  add(slot, geo, opts = {}) {
    place(geo, opts);
    let g = geo.index ? geo.toNonIndexed() : geo;
    if (opts.flat) g.computeVertexNormals();
    if (g !== geo) geo.dispose();
    if (this.project) boxProject(g);
    const tint = opts.tint ? new THREE.Color(opts.tint) : null;
    const count = g.attributes.position.count;
    const tints = new Float32Array(count * 3).fill(1);
    if (tint) for (let i = 0; i < count; i++) tint.toArray(tints, i * 3);
    g.setAttribute('color', new THREE.BufferAttribute(tints, 3));
    if (!g.attributes.uv) g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(count * 2), 2));
    for (const name of Object.keys(g.attributes)) {
      if (!['position', 'normal', 'color', 'uv'].includes(name)) g.deleteAttribute(name);
    }
    g.morphAttributes = {};
    if (!this.slots.has(slot)) this.slots.set(slot, []);
    this.slots.get(slot).push(g);
    return this;
  }

  /** `count` copies around the Y axis; `make(i, angle)` returns [geometry, opts] placed at that angle. */
  around(slot, count, radius, make, { y = 0, start = 0, arc = TAU } = {}) {
    for (let i = 0; i < count; i++) {
      const a = start + (i / count) * arc;
      const [geo, opts = {}] = make(i, a);
      place(geo, opts);
      this.add(slot, geo, { at: [Math.sin(a) * radius, y, Math.cos(a) * radius], rot: [0, a, 0], flat: opts.flat, tint: opts.tint });
    }
    return this;
  }

  mirror(slot, make, opts) {
    for (const side of [-1, 1]) this.add(slot, make(side), typeof opts === 'function' ? opts(side) : opts);
    return this;
  }

  /** @returns {Map<string, THREE.BufferGeometry>} */
  geometries() {
    const out = new Map();
    for (const [slot, list] of this.slots) {
      const merged = mergeGeometries(list, false);
      list.forEach((g) => g.dispose());
      this.bake(merged);
      out.set(slot, merged);
    }
    this.slots.clear();
    return out;
  }

  bake(geo) {
    const { position, normal, color } = geo.attributes;
    for (let i = 0; i < position.count; i++) {
      const height = THREE.MathUtils.smoothstep(position.getY(i), -0.05, this.shadeHeight);
      const facing = THREE.MathUtils.lerp(0.72, 1, normal.getY(i) * 0.5 + 0.5);
      const shade = THREE.MathUtils.lerp(this.groundShade, 1, height) * facing;
      color.setXYZ(i, color.getX(i) * shade, color.getY(i) * shade, color.getZ(i) * shade);
    }
  }

  /** @param {Record<string, THREE.Material>} materials */
  build(materials, { cast = true, receive = false } = {}) {
    const group = new THREE.Group();
    for (const [slot, geo] of this.geometries()) {
      const material = materials[slot];
      if (!material) throw new Error(`Sculpt: no material for slot "${slot}"`);
      const mesh = new THREE.Mesh(geo, material);
      const glow = material.isMeshBasicMaterial || material.transparent;
      mesh.castShadow = cast && !glow;
      mesh.receiveShadow = receive && !glow;
      mesh.name = slot;
      group.add(mesh);
    }
    return group;
  }
}

// ---- Materials ----
export const std = (color, roughness = 0.6, metalness = 0, extra = {}) =>
  new THREE.MeshStandardMaterial({ color, roughness, metalness, vertexColors: true, ...extra });

export const lit = (color, emissive = color, intensity = 1.2, extra = {}) =>
  new THREE.MeshStandardMaterial({ color, emissive, emissiveIntensity: intensity, roughness: 0.4, vertexColors: true, ...extra });

export const glass = (color, opacity = 0.72, extra = {}) =>
  new THREE.MeshPhysicalMaterial({
    color, roughness: 0.08, metalness: 0, transparent: true, opacity, clearcoat: 1, clearcoatRoughness: 0.08,
    envMapIntensity: 1.7, vertexColors: true, ...extra,
  });

/** Canvas texture; `draw(ctx, size)` paints it. */
export function paint(size, draw, { repeat = null, srgb = true } = {}) {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  draw(canvas.getContext('2d'), size);
  const tex = new THREE.CanvasTexture(canvas);
  if (srgb) tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  if (repeat) {
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(...repeat);
  }
  return tex;
}

/** Free every geometry, material and texture below `root`, once each. */
export function disposeTree(root) {
  const seen = new Set();
  const drop = (r) => {
    if (!r || seen.has(r) || r.userData?.shared) return;
    seen.add(r);
    r.dispose?.();
  };
  root.traverse((obj) => {
    if (obj.isInstancedMesh) obj.dispose();
    drop(obj.geometry);
    for (const m of [obj.material].flat()) {
      if (!m || m.userData?.shared) continue;
      for (const value of Object.values(m)) if (value?.isTexture) drop(value);
      for (const u of Object.values(m.uniforms || {})) if (u?.value?.isTexture) drop(u.value);
      drop(m);
    }
  });
  root.removeFromParent();
}
