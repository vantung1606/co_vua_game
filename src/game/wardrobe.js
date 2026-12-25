import { CATALOG_ITEMS } from '../../server/modules/catalog.js';
import { CharacterFactory, DEFAULT_CHARACTER } from '../scene/cosmetics/characters.js';
import { MEDIEVAL_KEY } from '../scene/cosmetics/sets/index.js';
import { createWarriorPiece } from '../scene/warriorFactory.js';
import { CHAMPION_SPOT } from './championSpot.js';

export const SLOTS = Object.freeze(['character', 'chess_set', 'board', 'arena', 'environment']);
export const CATALOG_BY_ID = new Map(CATALOG_ITEMS.map((i) => [i.item_id, i]));
export const STARTER_IDS = Object.freeze(Object.fromEntries(CATALOG_ITEMS.filter((i) => i.metadata.starter).map((i) => [i.slot, i.item_id])));

/** Scene keys for a set of equipped item ids; unknown or missing ids fall back to the starter item. */
export function keysFor(equipped = {}) {
  return Object.fromEntries(SLOTS.map((slot) => {
    const row = CATALOG_BY_ID.get(equipped[slot]);
    const item = row?.slot === slot && row.is_active ? row : CATALOG_BY_ID.get(STARTER_IDS[slot]);
    return [slot, item.metadata.key];
  }));
}

/** Puts the player's equipped items into the live scene. */
export class Wardrobe {
  /**
   * @param {{ scene: THREE.Scene, cosmetics: object, models: object, sculpted: object, canRespawn(): boolean, respawn(): void, onChange(): void }} deps
   */
  constructor(deps) {
    Object.assign(this, deps);
    this.characters = new CharacterFactory();
    this.set = MEDIEVAL_KEY;
    this.pendingSet = null;
    this.complete = false; // the current set stands on the board, complete
    this.champion = null;
    this.championKey = null;
    this.flipped = false;
  }

  /** Downloads what a set needs before its pieces can be built. */
  async prepareSet(key, onProgress) {
    if (key !== MEDIEVAL_KEY || this.models.armyReady) return [];
    return this.models.preloadAll(onProgress);
  }

  buildFrom(set, type, color) {
    if (this.sculpted.has(set)) return this.sculpted.create(set, type, color, { badgeTexture: this.models.getBadgeTexture(type, color) });
    return this.models.instantiate(type, color) || createWarriorPiece(type, color);
  }

  buildPiece(type, color) {
    return this.buildFrom(this.set, type, color);
  }

  /**
   * @param {Record<string, string>} equipped item id per slot
   * @param {(ratio: number) => void} [onProgress]
   * @returns {Promise<string[]>} model files that could not be downloaded
   */
  async wear(equipped, onProgress = () => {}) {
    const keys = keysFor(equipped);
    this.cosmetics.apply({ board: keys.board, arena: keys.arena, environment: keys.environment });
    this.placeChampion();
    this.wantedSet = keys.chess_set;
    const [missing] = await Promise.all([this.wearSet(keys.chess_set, onProgress), this.wearCharacter(keys.character)]);
    this.onChange();
    return missing;
  }

  async wearSet(key, onProgress) {
    if (key === this.set && this.complete) {
      this.pendingSet = null;
      return [];
    }
    const missing = await this.prepareSet(key, onProgress);
    if (this.wantedSet !== key) return [];
    this.pendingSet = key;
    this.complete = missing.length === 0;
    this.settleSet();
    return missing;
  }

  /** Swaps the pieces as soon as nothing on the board is moving. */
  settleSet() {
    if (!this.pendingSet || !this.canRespawn()) return;
    this.set = this.pendingSet;
    this.pendingSet = null;
    this.respawn();
    this.sculpted.prune([this.set]);
  }

  async wearCharacter(key = DEFAULT_CHARACTER) {
    if (key === this.championKey) return;
    this.championKey = key;
    let next;
    try {
      next = await this.characters.create(key);
    } catch (err) {
      // The champion is decoration: the game goes on without it and the next equip retries.
      console.warn('[Wardrobe] Champion unavailable', err);
      if (this.championKey === key) this.championKey = null;
      return;
    }
    if (this.championKey !== key) {
      next.dispose();
      return;
    }
    this.champion?.dispose();
    this.champion = next;
    next.group.scale.setScalar(1.3);
    this.scene.add(next.group);
    this.placeChampion();
  }

  /** @param {boolean} [flipped] true when the player looks from the black side */
  placeChampion(flipped = this.flipped) {
    this.flipped = flipped;
    if (!this.champion) return;
    const side = flipped ? -1 : 1;
    const round = Boolean(this.cosmetics.board3D.skin?.round);
    this.champion.group.position.set(CHAMPION_SPOT.x * side, round ? -0.045 : this.cosmetics.groundY, CHAMPION_SPOT.z * side);
    // Half towards the board, half towards the player's camera.
    this.champion.group.rotation.y = -Math.PI * 0.2 + (flipped ? Math.PI : 0);
  }

  setChampionVisible(visible) {
    if (this.champion) this.champion.group.visible = visible;
  }

  salute() {
    this.champion?.intro();
  }

  update(dt) {
    if (this.champion?.group.visible) this.champion.update(dt);
    this.settleSet();
  }
}
