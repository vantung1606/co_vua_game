import * as THREE from 'three';
import { createSoftParticleTexture } from '../textures.js';
import { Sculpt } from './kit.js';
import { SCULPTED_SETS } from './sets/index.js';

const HEIGHT = { p: 1.05, r: 1.22, n: 1.45, b: 1.55, q: 1.75, k: 2.05 };

/**
 * Builds pieces of the sculpted sets. Geometry is generated once per set and
 * piece type; materials once per set and side. All 32 pieces share them.
 */
export class SculptedPieceFactory {
  constructor() {
    this.cache = new Map(); // `${set}:${type}` -> Map<slot, geometry>
    this.materials = new Map(); // `${set}:${side}` -> Record<slot, material>
    this.shadowTexture = null;
    this.shadowGeometry = new THREE.PlaneGeometry(1.15, 1.15).rotateX(-Math.PI / 2);
    this.shadowMaterial = null;
  }

  has(setKey) {
    return Boolean(SCULPTED_SETS[setKey]);
  }

  geometries(setKey, type) {
    const id = `${setKey}:${type}`;
    if (!this.cache.has(id)) {
      const def = SCULPTED_SETS[setKey];
      const sculpt = new Sculpt(def.shading);
      def.pieces[type](sculpt);
      this.cache.set(id, sculpt.geometries());
    }
    return this.cache.get(id);
  }

  materialsFor(setKey, side) {
    const id = `${setKey}:${side}`;
    if (!this.materials.has(id)) this.materials.set(id, SCULPTED_SETS[setKey].materials(side));
    return this.materials.get(id);
  }

  contactShadow() {
    if (!this.shadowMaterial) {
      this.shadowTexture = createSoftParticleTexture();
      this.shadowMaterial = new THREE.MeshBasicMaterial({ map: this.shadowTexture, color: '#060c14', transparent: true, opacity: 0.55, depthWrite: false });
    }
    const mesh = new THREE.Mesh(this.shadowGeometry, this.shadowMaterial);
    mesh.position.y = 0.01;
    return mesh;
  }

  /**
   * @param {string} setKey @param {'p'|'r'|'n'|'b'|'q'|'k'} type @param {'w'|'b'} color
   * @param {{ badgeTexture?: THREE.Texture }} [opts]
   */
  create(setKey, type, color, { badgeTexture = null } = {}) {
    const materials = this.materialsFor(setKey, color);
    const root = new THREE.Group();
    const facing = new THREE.Group();
    facing.rotation.y = color === 'w' ? 0 : Math.PI;
    for (const [slot, geo] of this.geometries(setKey, type)) {
      const material = materials[slot];
      const mesh = new THREE.Mesh(geo, material);
      mesh.castShadow = true;
      facing.add(mesh);
    }
    facing.add(this.contactShadow());
    root.add(facing);

    let badge = null;
    if (badgeTexture) {
      badge = new THREE.Sprite(new THREE.SpriteMaterial({ map: badgeTexture, transparent: true, depthTest: false }));
      badge.position.y = HEIGHT[type] + 0.44;
      badge.scale.set(0.6, 0.6, 1);
      badge.renderOrder = 20;
      badge.visible = false;
      root.add(badge);
    }
    root.userData = {
      type, color, facing, badge, setKey,
      // isGlb: the animator's generic whole-body motion, which needs no rig
      isSculpted: true, isGlb: true, hasRiggedClips: false, rig: null, heroRig: null,
      palette: { magic: SCULPTED_SETS[setKey].magic[color] },
      phase: Math.random() * Math.PI * 2, baseY: 0,
    };
    return root;
  }

  /** Per-piece resources only; shared geometry stays cached for the next spawn. */
  release(piece) {
    piece.userData.badge?.material.dispose();
  }

  /** Free every cached set except the ones listed (called after the player switches sets). */
  prune(keep = []) {
    const kept = new Set(keep);
    for (const [id, parts] of this.cache) {
      if (kept.has(id.split(':')[0])) continue;
      parts.forEach((g) => g.dispose());
      this.cache.delete(id);
    }
    for (const [id, mats] of this.materials) {
      if (kept.has(id.split(':')[0])) continue;
      Object.values(mats).forEach((m) => m.dispose());
      this.materials.delete(id);
    }
  }
}
