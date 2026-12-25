import * as THREE from 'three';
import { disposeTree } from '../kit.js';
import { city, palace, space, stars } from './built.js';
import { skyDome } from './common.js';
import { forest, garden, isles, ocean, snow, waterfall } from './nature.js';

/** Sculpted environments by catalog key. "steppe" is steppeWorld.js. */
export const SCULPTED_ENVIRONMENTS = { garden, forest, snow, ocean, waterfall, palace, stars, city, isles, space };

const SHARE = { smooth: 0.45, balanced: 0.8, high: 1 };

/**
 * @param {string} key
 * @returns {{ group: THREE.Group, fog: THREE.Fog|null, light: object, clear(radius: number): void, setQuality(level: string): void, update(t: number): void, dispose(): void }}
 */
export function buildEnvironment(key) {
  const def = SCULPTED_ENVIRONMENTS[key];
  if (!def) throw new Error(`Unknown environment "${key}"`);
  const group = new THREE.Group();
  group.name = `environment:${key}`;
  const updates = [];
  const add = (part) => {
    const mesh = part.mesh ?? part;
    if (part.update) updates.push(part.update);
    group.add(mesh);
    return mesh;
  };
  add(skyDome(def.sky));
  def.build(add);
  let radius = 0;
  let share = 1;
  const refresh = () => group.traverse((o) => {
    if (o.userData.clear && o.userData.ground) o.userData.clear(radius, share);
    if (o.userData.particles) o.geometry.setDrawRange(0, Math.round(o.userData.particles * share));
  });
  return {
    group,
    fog: def.fog ? new THREE.Fog(...def.fog) : null,
    light: def.light,
    /** Hide ground cover an arena floor of this radius would swallow. */
    clear(r) { radius = r; refresh(); },
    setQuality(level) { share = SHARE[level] ?? 1; refresh(); },
    update: (t) => updates.forEach((fn) => fn(t)),
    dispose: () => disposeTree(group),
  };
}
