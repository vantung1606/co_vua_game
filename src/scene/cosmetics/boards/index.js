import * as THREE from 'three';
import { disposeTree, Sculpt } from '../kit.js';
import { DAIS } from './common.js';
import { celestial, crystal, cyber, golden, ice, wood } from './crafted.js';
import { forest, marble, obsidian, temple } from './stone.js';

/** Sculpted boards by catalog key. "steppe" and "dunes" are built into ChessBoard3D. */
export const SCULPTED_BOARDS = { marble, wood, crystal, golden, ice, obsidian, forest, celestial, cyber, temple };
export const BUILT_IN_BOARDS = ['steppe', 'dunes'];

/**
 * @param {string} key
 * @returns {{ group: THREE.Group, coords: string, dais: number, round: boolean, update(t: number, dt: number): void, dispose(): void }}
 */
export function buildBoardSkin(key) {
  const def = SCULPTED_BOARDS[key];
  if (!def) throw new Error(`Unknown board "${key}"`);
  const sculpt = new Sculpt({ groundShade: 1 });
  def.build(sculpt);
  const materials = def.materials();
  const group = sculpt.build(materials, { cast: true, receive: true });
  group.name = `board:${key}`;
  // Squares never cast: the shadow would only fall on themselves.
  for (const mesh of group.children) if (['light', 'dark'].includes(mesh.name)) mesh.castShadow = false;
  const extra = def.extra?.(materials);
  if (extra) group.add(extra);
  return {
    group,
    coords: def.coords,
    dais: DAIS,
    round: Boolean(def.round),
    update(time, dt) {
      def.animate?.(materials, time);
      if (extra) extra.rotation.y += extra.userData.spin * dt;
    },
    dispose: () => disposeTree(group),
  };
}
