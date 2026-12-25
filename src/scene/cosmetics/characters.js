import * as THREE from 'three';
import { GlbPieceManager } from '../glbLoader.js';
import { disposeSkeletons } from '../skeletons.js';

const adventurer = (asset, loadout, idle, intro, height = 2.1) => ({ assets: [asset], build: (m) => m.buildAdventurer(asset, loadout, { idleNames: idle }), intro, height });
const skeleton = (asset, opts, intro, height = 2.1) => ({
  assets: [asset, ...new Set([opts.rightWeapon, opts.leftWeapon].filter(Boolean))],
  build: (m) => m.buildSkeletonWarrior(asset, opts),
  intro,
  height,
});

/** The ten champions, by catalog key. `intro` is a list of clips; the first one the model has is played. */
export const CHARACTERS = Object.freeze({
  knight: adventurer('Knight', 'Knight_King', ['Idle'], ['Cheer']),
  ranger: adventurer('Rogue_Hooded', 'Ranger', ['Idle'], ['2H_Ranged_Shoot']),
  barbarian: adventurer('Barbarian', 'Barbarian', ['2H_Melee_Idle', 'Idle'], ['2H_Melee_Attack_Spin'], 2.2),
  rogue: adventurer('Rogue', 'Rogue', ['Idle'], ['Dualwield_Melee_Attack_Slice']),
  mage: adventurer('Mage', 'Mage', ['Idle'], ['Spellcast_Raise', 'Spellcasting'], 2.3),
  minion: skeleton('Skeleton_Minion', { rightWeapon: 'Skeleton_Blade', leftWeapon: 'Skeleton_Shield_Small_A' }, ['Skeletons_Awaken_Standing', 'Taunt'], 1.95),
  bonerogue: skeleton('Skeleton_Rogue', { rightWeapon: 'Skeleton_Crossbow', idleNames: ['Idle_B', 'Idle'] }, ['1H_Ranged_Shoot', 'Taunt']),
  bonewarlord: skeleton('Skeleton_Warrior', { rightWeapon: 'Skeleton_Axe', leftWeapon: 'Skeleton_Shield_Large_A' }, ['Taunt_Longer', 'Taunt'], 2.25),
  necromancer: skeleton('Skeleton_Mage', { rightWeapon: 'Skeleton_Staff', idleNames: ['Idle'] }, ['Spellcast_Summon', 'Spellcast_Raise'], 2.15),
  cavalier: { assets: ['Knight', 'Horse_White'], mounted: true, intro: ['AnimalArmature|Jump_toIdle'], height: 2.9 },
});

export const DEFAULT_CHARACTER = 'knight';

/** Scales a model to `height` and stands it on the origin, measuring only what is visible. */
function stand(model, height) {
  model.updateMatrixWorld(true);
  const box = new THREE.Box3();
  model.traverseVisible((o) => o.isMesh && box.expandByObject(o));
  const scale = height / Math.max(0.01, box.max.y - box.min.y);
  model.scale.multiplyScalar(scale);
  model.position.set(0, -box.min.y * scale, 0);
}

function playIntro(mixer, clips, names, idle) {
  const clip = names.map((n) => clips.find((c) => c.name === n)).find(Boolean);
  if (!clip) return false;
  const action = mixer.clipAction(clip).reset().setLoop(THREE.LoopOnce, 1);
  action.clampWhenFinished = true;
  idle?.fadeOut(0.15);
  action.fadeIn(0.15).play();
  const back = (e) => {
    if (e.action !== action) return;
    mixer.removeEventListener('finished', back);
    action.fadeOut(0.3);
    idle?.reset().fadeIn(0.3).play();
  };
  mixer.addEventListener('finished', back);
  return true;
}

/** Loads champions on demand; model files are downloaded once and shared between instances. */
export class CharacterFactory {
  constructor() {
    this.models = new GlbPieceManager();
    this.models.setPalette('classic');
  }

  /**
   * @param {string} key @param {(ratio: number) => void} [onProgress]
   * @returns {Promise<{ key: string, group: THREE.Group, height: number, intro(): void, update(dt: number): void, dispose(): void }>}
   */
  async create(key, onProgress) {
    const def = CHARACTERS[key];
    if (!def) throw new Error(`Unknown character: ${key}`);
    const failed = await this.models.loadAssets(def.assets, onProgress);
    if (failed.length) throw new Error(`Model files unavailable: ${failed.join(', ')}`);
    return def.mounted ? this.mounted(key, def) : this.onFoot(key, def);
  }

  onFoot(key, def) {
    const { model, mixer, actions } = def.build(this.models);
    // This factory ticks its own mixers, so the shared scheduler must not hold on to them.
    this.models.mixers.delete(mixer);
    this.models.mixerPhase.delete(mixer);
    const group = new THREE.Group();
    group.add(model);
    mixer.update(0.001);
    stand(model, def.height);
    const { clips } = this.models.cache.get(def.assets[0]);
    return {
      key, group, height: def.height,
      intro: () => playIntro(mixer, clips, def.intro, actions.idle),
      update: (dt) => mixer.update(dt),
      dispose: () => {
        mixer.stopAllAction();
        mixer.uncacheRoot(model);
        disposeSkeletons(model);
        group.removeFromParent();
      },
    };
  }

  mounted(key, def) {
    const piece = this.models.instantiate('n', 'w');
    const { mixer, extraMixers, actions, facing } = piece.userData;
    const mixers = [mixer, ...extraMixers];
    mixers.forEach((m) => {
      this.models.mixers.delete(m);
      this.models.mixerPhase.delete(m);
    });
    // Pieces face away from their own side; champions face the viewer like the others.
    facing.rotation.y = Math.PI;
    facing.scale.setScalar(def.height / 2.28);
    const { clips } = this.models.cache.get('Horse_White');
    return {
      key, group: piece, height: def.height,
      intro: () => playIntro(mixer, clips, def.intro, actions.idle),
      update: (dt) => mixers.forEach((m) => m.update(dt)),
      dispose: () => {
        this.models.disposePiece(piece);
        piece.removeFromParent();
      },
    };
  }
}
