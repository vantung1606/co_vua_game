import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { ChessBoard3D, squareToWorldPos } from './chessBoard3D.js';
import { CharacterFactory } from './cosmetics/characters.js';
import { createLightRig } from './stage.js';
import { warmUp } from './warmUp.js';

const BACK_RANK = ['r', 'n', 'b', 'q', 'k', 'b', 'n', 'r'];
const FILES = 'abcdefgh';

/** Where the camera starts for each kind of product, and how close the player may go. */
const FRAMING = {
  character: { pos: [1.35, 1.95, 4.9], look: [0, 1.02, 0], min: 2.4, max: 9 },
  chess_set: { pos: [6.4, 6.6, 12.6], look: [0, 0.3, 0], min: 3, max: 20 },
  board: { pos: [7.4, 10.4, 14.6], look: [0, -0.5, 0], min: 4, max: 24 },
  arena: { pos: [5, 7.6, 20], look: [0, 1.4, 0], min: 9, max: 34 },
  environment: { pos: [5, 5.4, 21], look: [0, 3, 0], min: 9, max: 38 },
  bundle: { pos: [5, 7.6, 20], look: [0, 1.4, 0], min: 9, max: 34 },
};

const BACKDROP_VERTEX = 'varying vec3 vP; void main(){ vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }';
const BACKDROP_FRAGMENT = `varying vec3 vP; uniform vec3 uGlow; uniform vec3 uDeep;
void main(){ gl_FragColor = vec4(mix(uGlow, uDeep, smoothstep(0.02, 0.6, normalize(vP).y)), 1.0);
#include <tonemapping_fragment>
#include <colorspace_fragment>
}`;

/** A quiet round room: plinth, floor and a backdrop tinted with the product's own colours. */
function createStudio(environmentMap) {
  const scene = new THREE.Scene();
  scene.environment = environmentMap;
  scene.fog = new THREE.Fog('#000000', 9, 46); // melts the floor into the backdrop
  const rig = createLightRig(scene);
  const backdrop = new THREE.Mesh(
    new THREE.SphereGeometry(60, 24, 16),
    new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, uniforms: { uGlow: { value: new THREE.Color() }, uDeep: { value: new THREE.Color() } }, vertexShader: BACKDROP_VERTEX, fragmentShader: BACKDROP_FRAGMENT })
  );
  const floor = new THREE.Mesh(new THREE.CircleGeometry(58, 48).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ roughness: 0.62, metalness: 0.05 }));
  floor.receiveShadow = true;
  const plinth = new THREE.Group();
  const stone = new THREE.MeshStandardMaterial({ color: '#d9cfb9', roughness: 0.7 });
  const brass = new THREE.MeshStandardMaterial({ color: '#c79a4e', roughness: 0.32, metalness: 0.85 });
  const step = (r, h, y, mat) => {
    const mesh = new THREE.Mesh(new THREE.CylinderGeometry(r, r * 1.03, h, 48), mat);
    mesh.position.y = y;
    mesh.receiveShadow = true;
    mesh.castShadow = true;
    plinth.add(mesh);
  };
  step(1.5, 0.22, -0.11, stone);
  step(1.56, 0.05, -0.245, brass);
  step(1.85, 0.2, -0.37, stone);
  scene.add(backdrop, floor, plinth);
  return {
    scene, rig, plinth, floor,
    tint([light, deep]) {
      const dark = new THREE.Color(deep);
      const glow = new THREE.Color(light).lerp(dark, 0.42).multiplyScalar(0.72);
      backdrop.material.uniforms.uGlow.value.copy(glow);
      backdrop.material.uniforms.uDeep.value.copy(dark).multiplyScalar(0.3);
      scene.fog.color.copy(glow);
      floor.material.color.copy(dark).lerp(glow, 0.5).multiplyScalar(0.7);
    },
  };
}

/**
 * Shows any product in 3D with the game's own renderer: characters, sets and
 * boards in a small studio; arenas, environments and bundles in the live world.
 */
export class Showroom {
  /**
   * @param {{ renderer: THREE.WebGLRenderer, world: { scene: THREE.Scene, cosmetics: object, setPiecesVisible(v: boolean): void },
   *   buildPiece(set: string, type: string, color: string): THREE.Object3D, releasePiece(piece: THREE.Object3D): void,
   *   prepareSet(set: string, onProgress?: (r: number) => void): Promise<void>, characters?: CharacterFactory }} deps
   */
  constructor(deps) {
    Object.assign(this, deps);
    this.characters ??= new CharacterFactory();
    this.camera = new THREE.PerspectiveCamera(40, 1, 0.1, 340);
    this.studio = null;
    this.board = null;
    this.controls = null;
    this.stageScene = null;
    this.models = []; // characters on show
    this.army = [];
    this.savedLoadout = null;
    this.ticket = 0; // raised on every open/close so a slow load cannot appear in a later view
    this.time = 0;
    this.ready = false; // set once the current product can be drawn without a hitch
  }

  get active() {
    return Boolean(this.stageScene);
  }

  /**
   * @param {{ slot: string, metadata: { key: string, accents: string[] } }} item
   * @param {{ parts?: object[], onProgress?: (ratio: number) => void, loadout?: object }} [opts]
   *   parts: contents of a bundle; loadout: overrides for the world shots
   * @returns {Promise<boolean>} false when another view replaced this one while it was loading
   */
  async open(item, { parts = [], onProgress = () => {}, loadout = {} } = {}) {
    this.clear();
    const ticket = this.ticket;
    const current = () => ticket === this.ticket;
    const { slot, metadata: { key } } = item;
    if (slot === 'character') await this.showCharacters([key], onProgress, current);
    else if (slot === 'chess_set') await this.showSet(key, onProgress, current);
    else if (slot === 'board') this.showBoard(key);
    else await this.showWorld(slot, key, parts, loadout, onProgress, current);
    if (!current()) return false;
    if (this.stageScene === this.studio?.scene) this.studio.tint(item.metadata.accents);
    this.frame(slot);
    await warmUp(this.renderer, this.stageScene, this.camera);
    if (!current()) return false;
    this.ready = true;
    onProgress(1);
    return true;
  }

  ensureStudio() {
    this.studio ??= createStudio(this.world.scene.environment);
    this.studio.rig.sun.castShadow = this.renderer.shadowMap.enabled;
    this.stageScene = this.studio.scene;
    return this.studio;
  }

  async showCharacters(keys, onProgress, current) {
    const models = await Promise.all(keys.map((k) => this.characters.create(k, onProgress)));
    if (!current()) {
      models.forEach((m) => m.dispose());
      return;
    }
    const { scene, plinth, floor } = this.ensureStudio();
    plinth.visible = true;
    floor.position.y = -0.47;
    this.models = models;
    models.forEach((m) => {
      scene.add(m.group);
      m.intro();
    });
  }

  boardOnFloor(key) {
    const { scene, plinth, floor } = this.ensureStudio();
    plinth.visible = false;
    this.board ??= new ChessBoard3D(scene);
    this.board.group.visible = true;
    floor.position.y = -0.09 - this.board.setSkin(key);
  }

  showBoard(key) {
    this.boardOnFloor(key);
  }

  async showSet(key, onProgress, current) {
    await this.prepareSet(key, onProgress);
    if (!current()) return;
    this.boardOnFloor(this.world.cosmetics.loadout.board);
    BACK_RANK.forEach((type, f) => {
      for (const [piece, color, rank] of [[type, 'w', 1], ['p', 'w', 2], ['p', 'b', 7], [type, 'b', 8]]) {
        const mesh = this.buildPiece(key, piece, color);
        mesh.position.copy(squareToWorldPos(`${FILES[f]}${rank}`));
        this.studio.scene.add(mesh);
        this.army.push(mesh);
      }
    });
  }

  async showWorld(slot, key, parts, loadout, onProgress, current) {
    const { cosmetics } = this.world;
    const cast = parts.filter((p) => p.slot === 'character').map((p) => p.metadata.key);
    const models = await Promise.all(cast.map((k) => this.characters.create(k, onProgress)));
    if (!current()) {
      models.forEach((m) => m.dispose());
      return;
    }
    this.savedLoadout ??= { ...cosmetics.loadout };
    const inBundle = Object.fromEntries(parts.filter((p) => p.slot !== 'character').map((p) => [p.slot, p.metadata.key]));
    // An environment is shown without walls in front of it.
    const own = slot === 'environment' ? { arena: 'none', environment: key } : slot === 'arena' ? { arena: key } : inBundle;
    cosmetics.apply({ ...this.savedLoadout, ...own, ...loadout });
    this.world.setPiecesVisible(false);
    this.stageScene = this.world.scene;
    this.models = models;
    models.forEach((m, i) => {
      m.group.position.set((i - (models.length - 1) / 2) * 2.6, 0, 2.4);
      m.group.scale.setScalar(1.25);
      this.stageScene.add(m.group);
      m.intro();
    });
  }

  frame(slot) {
    const { pos, look, min, max } = FRAMING[slot];
    this.camera.position.set(...pos);
    this.home = { pos, look };
    this.limits = { min, max };
    this.fitDistance();
    this.camera.lookAt(...look);
    if (!this.controls) return;
    Object.assign(this.controls, { minDistance: min, maxDistance: max * this.pullBack });
    this.controls.target.set(...look);
    this.controls.update();
  }

  /** Narrow viewports need more distance to show the same width. */
  fitDistance() {
    this.pullBack = Math.min(1.9, Math.max(1, 1.35 / this.camera.aspect));
    const look = new THREE.Vector3(...this.home.look);
    this.camera.position.sub(look).multiplyScalar(this.pullBack).add(look);
  }

  /** @param {HTMLElement} element receives the drag and wheel input */
  attachControls(element, { autoRotate = true } = {}) {
    this.controls?.dispose();
    const c = new OrbitControls(this.camera, element);
    Object.assign(c, { enableDamping: true, dampingFactor: 0.07, enablePan: false, autoRotate, autoRotateSpeed: 0.9, maxPolarAngle: Math.PI * 0.485 });
    c.addEventListener('start', () => { c.autoRotate = false; });
    this.controls = c;
  }

  resize(width, height) {
    this.camera.aspect = width / Math.max(1, height);
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height);
  }

  zoom(factor) {
    const { target, minDistance, maxDistance } = this.controls;
    const offset = this.camera.position.clone().sub(target);
    offset.setLength(THREE.MathUtils.clamp(offset.length() * factor, minDistance, maxDistance));
    this.camera.position.copy(target).add(offset);
  }

  reset(slot) {
    this.frame(slot);
  }

  playIntro() {
    this.models.forEach((m) => m.intro());
  }

  /** Advances and draws the current view. */
  render(dt) {
    if (!this.ready) return;
    this.time += dt;
    this.controls?.update(dt);
    this.models.forEach((m) => m.update(dt));
    if (this.stageScene === this.world.scene) {
      this.world.cosmetics.update(this.time, dt, this.camera.position);
      this.renderer.toneMappingExposure = this.world.cosmetics.mood.exposure;
    } else {
      this.board?.update(this.time, dt);
      this.renderer.toneMappingExposure = 0.98;
    }
    if (this.renderer.shadowMap.enabled) this.renderer.shadowMap.needsUpdate = true;
    this.renderer.render(this.stageScene, this.camera);
  }

  /** Takes the current product off show; the studio itself stays for the next one. */
  clear() {
    this.ticket++;
    this.ready = false;
    this.models.forEach((m) => m.dispose());
    this.models = [];
    this.army.forEach((piece) => {
      piece.removeFromParent();
      this.releasePiece(piece);
    });
    this.army = [];
    if (this.board) this.board.group.visible = false;
    this.stageScene = null;
  }

  /** Leaves the showroom: puts the player's own world back and frees everything. */
  close() {
    this.clear();
    if (this.savedLoadout) {
      this.world.cosmetics.apply(this.savedLoadout);
      this.savedLoadout = null;
    }
    this.world.setPiecesVisible(true);
    this.controls?.dispose();
    this.controls = null;
    this.board?.dispose();
    this.board = null;
    this.studio?.scene.traverse((o) => {
      o.geometry?.dispose();
      o.material?.dispose?.();
      o.shadow?.map?.dispose();
    });
    this.studio = null;
  }
}
