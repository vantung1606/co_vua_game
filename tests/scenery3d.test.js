import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { CATALOG_ITEMS } from '../server/modules/catalog.js';
import { CHAMPION_SPOT } from '../src/game/championSpot.js';
import { squareToWorldPos } from '../src/scene/chessBoard3D.js';
import { buildArena } from '../src/scene/cosmetics/arenas/index.js';
import { buildEnvironment } from '../src/scene/cosmetics/environments/index.js';
import { installFakeCanvas } from './helpers/canvas.js';

installFakeCanvas();

const keys = (slot) => CATALOG_ITEMS.filter((i) => i.slot === slot && i.is_active && i.metadata.key !== 'steppe').map((i) => i.metadata.key);
/** The three camera presets of a landscape match, seen from White's side; Black's are mirrored. */
const CAMERAS = [[0, 7.6, 14.8], [0, 19.6, 5.8], [0, 25.4, 0.44]];

/** Solid things only: glows, mist and water sheets are not obstacles. */
function solids(group) {
  group.updateMatrixWorld(true);
  const list = [];
  group.traverse((o) => { if (o.isMesh && o.visible && !o.material.transparent) list.push(o); });
  return list;
}

/** First solid object between the camera and any square, at board level or piece height. */
function blocker(meshes) {
  const ray = new THREE.Raycaster();
  for (const side of [1, -1]) for (const [x, y, z] of CAMERAS) for (const file of 'abcdefgh') for (const rank of '12345678') for (const lift of [0.08, 1.4]) {
    const eye = new THREE.Vector3(x, y, z * side);
    const goal = squareToWorldPos(file + rank).setY(lift);
    const way = goal.clone().sub(eye);
    ray.set(eye, way.clone().normalize());
    ray.far = way.length() - 0.05;
    const hit = ray.intersectObjects(meshes, false)[0];
    if (hit) return `${hit.object.name || hit.object.geometry.type} hides ${file}${rank} from ${eye.toArray()} at ${hit.point.toArray().map((n) => n.toFixed(1))}`;
  }
  return null;
}

/** Anything solid standing where the champion stands. */
function standsInChampion(meshes) {
  const ray = new THREE.Raycaster();
  for (const side of [1, -1]) for (const [dx, dz] of [[0, 0], [0.4, 0], [-0.4, 0], [0, 0.4], [0, -0.4]]) {
    ray.set(new THREE.Vector3(CHAMPION_SPOT.x * side + dx, 2.7, CHAMPION_SPOT.z * side + dz), new THREE.Vector3(0, -1, 0));
    ray.far = 2.3;
    const hit = ray.intersectObjects(meshes, false)[0];
    if (hit) return hit.point.toArray().map((n) => n.toFixed(2)).join();
  }
  return null;
}

for (const [slot, build, count] of [['arena', buildArena, 10], ['environment', buildEnvironment, 10]]) {
  test(`${slot}s: ten new ones, none hides the board or stands in the champion's place`, () => {
    assert.equal(keys(slot).length, count);
    for (const key of keys(slot)) {
      const place = build(key);
      const meshes = solids(place.group);
      assert.ok(meshes.length, `${key} is empty`);
      assert.equal(blocker(meshes), null, key);
      assert.equal(standsInChampion(meshes), null, `${key}: champion`);
      place.dispose();
    }
  });
}
