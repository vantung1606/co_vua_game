// Dev-only page: renders cosmetics on their own for review and for the shop thumbnails.
import * as THREE from 'three';
import { applyLight, createEnvironmentMap, createLightRig } from '../src/scene/stage.js';
import { ChessBoard3D } from '../src/scene/chessBoard3D.js';
import { buildArena } from '../src/scene/cosmetics/arenas/index.js';
import { buildEnvironment } from '../src/scene/cosmetics/environments/index.js';
import { SculptedPieceFactory } from '../src/scene/cosmetics/pieceFactory.js';
import { thumb, thumbFile } from './thumbs.js';

const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true, alpha: false });
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 0.96;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
document.body.appendChild(renderer.domElement);
const env = createEnvironmentMap(renderer);

/** All twelve pieces of a set in two rows, for eyeballing the sculpts. */
function lineup(key, { w = 1500, h = 700, elev = 3.4 } = {}) {
  renderer.setSize(w, h);
  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#6d8a86');
  scene.environment = env;
  scene.add(new THREE.HemisphereLight('#b2d6f4', '#2e4d31', 0.48));
  const sun = new THREE.DirectionalLight('#ffeed2', 1.82);
  sun.position.set(6, 9, 7);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  scene.add(sun);
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(40, 40).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: '#8c8470', roughness: 0.9 }));
  floor.receiveShadow = true;
  scene.add(floor);
  const factory = new SculptedPieceFactory();
  ['p', 'r', 'n', 'b', 'q', 'k'].forEach((type, i) => {
    for (const color of ['w', 'b']) {
      const piece = factory.create(key, type, color);
      piece.position.set((i - 2.5) * 1.25 + (color === 'b' ? 0.1 : 0), 0, color === 'w' ? 0.9 : -1.0);
      piece.rotation.y = (color === 'w' ? Math.PI : 0) + (type === 'n' ? 0.9 : 0.25);
      scene.add(piece);
    }
  });
  const camera = new THREE.PerspectiveCamera(30, w / h, 0.1, 100);
  camera.position.set(0, elev, 7.4);
  camera.lookAt(0, 0.75, -0.1);
  renderer.render(scene, camera);
  factory.prune();
}

/** One board on neutral ground, from the usual playing angle. */
function board(key, { w = 1100, h = 760, pieces = null, pos = [0, 9.2, 14.6] } = {}) {
  renderer.setSize(w, h);
  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#7f9a96');
  scene.environment = env;
  const rig = createLightRig(scene);
  rig.sun.shadow.mapSize.set(2048, 2048);
  const b = new ChessBoard3D(scene);
  const dais = b.setSkin(key);
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(90, 90).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: '#75806c', roughness: 0.95 }));
  floor.position.y = -0.08 - dais;
  floor.receiveShadow = true;
  scene.add(floor);
  const factory = new SculptedPieceFactory();
  if (pieces) ['r', 'n', 'b', 'q', 'k', 'b', 'n', 'r'].forEach((type, f) => [['w', type, 0], ['w', 'p', 1], ['b', 'p', 6], ['b', type, 7]].forEach(([c, ty, r]) => {
    const p = factory.create(pieces, ty, c);
    p.position.set((f - 3.5) * 1.6, 0, (3.5 - r) * 1.6);
    scene.add(p);
  }));
  const camera = new THREE.PerspectiveCamera(46, w / h, 0.1, 200);
  camera.position.set(...pos);
  camera.lookAt(0, -0.3, 0);
  renderer.info.reset();
  renderer.render(scene, camera);
  const info = { calls: renderer.info.render.calls, tris: renderer.info.render.triangles };
  b.dispose();
  factory.prune();
  return info;
}

/** An environment with the default board on it. */
function environment(key, { w = 1100, h = 700, pos = [6, 7.5, 21], look = [0, 1.5, 0], arena: arenaKey = null, boardKey = 'steppe', envKey = key, time = 3 } = {}) {
  renderer.setSize(w, h);
  const scene = new THREE.Scene();
  scene.environment = env;
  const rig = createLightRig(scene);
  const t0 = performance.now();
  const world = buildEnvironment(envKey);
  const arena = arenaKey ? buildArena(arenaKey) : null;
  const buildMs = Math.round(performance.now() - t0);
  const b = new ChessBoard3D(scene);
  const dais = b.setSkin(boardKey);
  world.group.position.y = -dais - (arena?.sink ?? 0);
  world.clear(arena?.radius ?? 0);
  scene.add(world.group);
  if (arena) {
    arena.group.position.y = -dais;
    arena.update(time, 0, new THREE.Vector3(...pos));
    scene.add(arena.group);
  }
  scene.fog = world.fog;
  applyLight(rig, world.light, arena?.light);
  renderer.toneMappingExposure = world.light.exposure;
  world.update(time);
  const camera = new THREE.PerspectiveCamera(46, w / h, 0.2, 340);
  camera.position.set(...pos);
  camera.lookAt(...look);
  renderer.render(scene, camera);
  const info = { calls: renderer.info.render.calls, tris: renderer.info.render.triangles, buildMs };
  b.dispose();
  world.dispose();
  arena?.dispose();
  renderer.toneMappingExposure = 0.96;
  return info;
}

window.studio = { lineup, board, environment, thumb: (id, opts) => thumb(renderer, id, opts), thumbFile: (id, opts) => thumbFile(renderer, id, opts) };
window.studioReady = true;
