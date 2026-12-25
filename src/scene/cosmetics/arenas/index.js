import * as THREE from 'three';
import { disposeTree, Sculpt } from '../kit.js';
import { celestialgarden, crystalpalace, cyberarena, icetemple, island } from './fantasy.js';
import { castle, desert, fortress, hall, sanctuary } from './masonry.js';

/** Sculpted arenas by catalog key. "steppe" (two kingdoms) lives in steppeWorld.js. */
export const SCULPTED_ARENAS = { castle, desert, sanctuary, icetemple, hall, fortress, crystalpalace, island, cyberarena, celestialgarden };

/** A flank is hidden once the camera is about to pass through it. */
const HIDE_AT = 15.5;
const OUTWARD = [[0, 1], [1, 0], [0, -1], [-1, 0]];

/**
 * @param {string} key
 * @returns {{ group: THREE.Group, radius: number, sink: number, light: object|undefined, update(t: number, dt: number, eye: THREE.Vector3): void, dispose(): void }}
 */
export function buildArena(key) {
  const def = SCULPTED_ARENAS[key];
  if (!def) throw new Error(`Unknown arena "${key}"`);
  const materials = def.materials();
  const shading = { groundShade: 0.62, shadeHeight: 2.6, project: true };
  const group = new THREE.Group();
  group.name = `arena:${key}`;

  const floor = new Sculpt({ ...shading, groundShade: 1 });
  def.floor(floor);
  group.add(floor.build(materials, { cast: false, receive: true }));

  const sides = OUTWARD.map((_, i) => {
    const sculpt = new Sculpt(shading);
    def.side(sculpt, i);
    const flank = sculpt.build(materials, { cast: false, receive: false });
    flank.rotation.y = (i * Math.PI) / 2;
    flank.name = `side:${i}`;
    group.add(flank);
    return flank;
  });
  const extra = def.extra?.(materials);
  if (extra) group.add(extra.mesh);

  return {
    group,
    radius: def.radius,
    sink: def.sink ?? 0,
    light: def.light,
    update(time, dt, eye) {
      def.animate?.(materials, time);
      extra?.update(time);
      if (eye) sides.forEach((flank, i) => { flank.visible = eye.x * OUTWARD[i][0] + eye.z * OUTWARD[i][1] < HIDE_AT; });
    },
    dispose: () => disposeTree(group),
  };
}
