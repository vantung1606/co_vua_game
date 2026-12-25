// Dev-only: composes the shop picture of every product with the same showroom the game uses.
import * as THREE from 'three';
import { CATALOG_ITEMS } from '../server/modules/catalog.js';
import { ChessBoard3D } from '../src/scene/chessBoard3D.js';
import { CosmeticsManager } from '../src/scene/cosmetics/manager.js';
import { SculptedPieceFactory } from '../src/scene/cosmetics/pieceFactory.js';
import { GlbPieceManager } from '../src/scene/glbLoader.js';
import { Showroom } from '../src/scene/showroom.js';
import { createEnvironmentMap, createLightRig } from '../src/scene/stage.js';
import { buildSteppeWorld } from '../src/scene/steppeWorld.js';

const BY_ID = new Map(CATALOG_ITEMS.map((i) => [i.item_id, i]));

/** Surroundings that flatter each arena, and closer shots where the default framing is too wide. */
const SCENERY = {
  arena_ancient_castle: { environment: 'garden' }, arena_desert_palace: { environment: 'ocean' }, arena_forest_sanctuary: { environment: 'forest', board: 'forest' },
  arena_ice_temple: { environment: 'snow', board: 'ice' }, arena_royal_hall: { environment: 'palace', board: 'marble' }, arena_dark_fortress: { environment: 'stars', board: 'obsidian' },
  arena_crystal_palace: { environment: 'waterfall', board: 'crystal' }, arena_floating_island: { environment: 'isles' }, arena_cyber_arena: { environment: 'city', board: 'cyber' },
  arena_celestial_garden: { environment: 'stars', board: 'celestial' }, bundle_bone_legion: { environment: 'stars', board: 'obsidian' },
};
const SHOTS = {
  chess_set: { pos: [2.6, 3.1, 9.6], look: [1.1, 0.75, 4.2] },
  set_medieval_kingdom: { pos: [4.6, 3.1, -0.9], look: [0.5, 0.7, 4.6] },
  board: { pos: [7.2, 11.2, 15.4], look: [-0.55, -0.9, 0] },
  character: { pos: [1.15, 1.75, 3.9], look: [0, 1.0, 0] },
  char_royal_cavalier: { pos: [2.6, 1.9, 4.5], look: [0, 1.4, 0] },
  environment: { pos: [5, 4.6, 22], look: [0, 4, 0] },
  bundle_bone_legion: { pos: [2.2, 2.6, 11.5], look: [0, 1.6, 0] },
  bundle_frozen_realm: { pos: [-15.5, 4.2, 16.5], look: [0, 2.6, -1] },
  bundle_neon_age: { pos: [-14.5, 3.6, 15.5], look: [0, 3.2, -1] },
  bundle_royal_court: { pos: [-9.5, 3.4, 15.5], look: [0, 3.4, -2] },
  bundle_deep_forest: { pos: [3, 4.4, 14], look: [0, 1.7, 0] },
};

let room = null;
async function open(renderer) {
  if (room) return room;
  const scene = new THREE.Scene();
  scene.environment = createEnvironmentMap(renderer);
  const lightRig = createLightRig(scene);
  const steppeWorld = buildSteppeWorld(scene, {});
  steppeWorld.setQuality('high');
  const board3D = new ChessBoard3D(scene);
  const cosmetics = new CosmeticsManager({ scene, board3D, steppeWorld, lightRig, renderer });
  cosmetics.setQuality('high');
  const models = new GlbPieceManager();
  models.setPalette('colorblind');
  const sculpted = new SculptedPieceFactory();
  room = new Showroom({
    renderer,
    world: { scene, cosmetics, setPiecesVisible() {} },
    prepareSet: (key) => (key === 'medieval' ? models.preloadAll() : Promise.resolve()),
    buildPiece: (set, type, color) => (sculpted.has(set) ? sculpted.create(set, type, color) : models.instantiate(type, color)),
    releasePiece: (piece) => models.disposePiece(piece),
  });
  // Props of the steppe kingdom stream in; give them time once.
  await new Promise((done) => { THREE.DefaultLoadingManager.onLoad = done; setTimeout(done, 6000); });
  room.models3d = models;
  return room;
}

/** @param {THREE.WebGLRenderer} renderer @param {string} id catalog item id */
export async function thumb(renderer, id, { w = 960, h = 720, shot = null } = {}) {
  const show = await open(renderer);
  const item = BY_ID.get(id);
  show.resize(w, h);
  const parts = (item.metadata.items || []).map((i) => BY_ID.get(i));
  await show.open(item, { parts, loadout: SCENERY[id] || {} });
  const framing = shot || SHOTS[id] || SHOTS[item.slot];
  if (framing) {
    show.camera.position.set(...framing.pos);
    show.camera.lookAt(...framing.look);
  }
  // Settle idle poses, then stop on a calm frame.
  show.models3d.update(0.8, false);
  for (let i = 0; i < 80; i++) show.models.forEach((m) => m.update(0.05));
  show.time = 3;
  show.render(0.016);
  show.render(0.016);
  const { calls, triangles } = renderer.info.render;
  return { calls, triangles };
}

/** The same picture as compressed WebP, drawn at twice the size and scaled down for clean edges. */
export async function thumbFile(renderer, id, { w = 640, h = 480, quality = 0.84 } = {}) {
  const info = await thumb(renderer, id, { w: w * 2, h: h * 2 });
  const out = Object.assign(document.createElement('canvas'), { width: w, height: h });
  const ctx = out.getContext('2d');
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(renderer.domElement, 0, 0, w, h);
  return { ...info, data: out.toDataURL('image/webp', quality).split(',')[1] };
}
