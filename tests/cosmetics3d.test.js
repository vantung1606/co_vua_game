import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { CATALOG_ITEMS } from '../server/modules/catalog.js';
import { Sculpt } from '../src/scene/cosmetics/kit.js';
import { MEDIEVAL_KEY, SCULPTED_SETS } from '../src/scene/cosmetics/sets/index.js';

const keys = (slot) => CATALOG_ITEMS.filter((i) => i.slot === slot && i.is_active).map((i) => i.metadata.key);

test('ten chess sets: every piece exists, fits its square and stays within budget', () => {
  assert.deepEqual(keys('chess_set').sort(), [MEDIEVAL_KEY, ...Object.keys(SCULPTED_SETS)].sort());
  const signatures = new Set();
  for (const [key, def] of Object.entries(SCULPTED_SETS)) {
    const slots = new Set();
    let armyTriangles = 0;
    const heights = {};
    for (const [type, count] of Object.entries({ p: 16, r: 4, n: 4, b: 4, q: 2, k: 2 })) {
      const sculpt = new Sculpt(def.shading);
      def.pieces[type](sculpt);
      const box = new THREE.Box3();
      let triangles = 0;
      for (const [slot, geo] of sculpt.geometries()) {
        slots.add(slot);
        geo.computeBoundingBox();
        box.union(geo.boundingBox);
        triangles += geo.attributes.position.count / 3;
        assert.ok(geo.attributes.position.array.every(Number.isFinite), `${key}.${type}.${slot} has NaN`);
      }
      armyTriangles += triangles * count;
      heights[type] = box.max.y;
      signatures.add(`${type}:${triangles}:${box.max.y.toFixed(3)}`);
      const reach = Math.max(-box.min.x, box.max.x, -box.min.z, box.max.z);
      assert.ok(reach <= 0.78, `${key}.${type} reaches ${reach.toFixed(2)} past its square`);
      assert.ok(box.min.y > -0.06 && box.min.y < 0.05, `${key}.${type} floats or sinks: ${box.min.y.toFixed(3)}`);
    }
    assert.ok(heights.k > heights.q && heights.q > heights.p && heights.k < 2.25, `${key} heights ${JSON.stringify(heights)}`);
    assert.ok(armyTriangles < 260_000, `${key} army is ${armyTriangles} triangles`);
    for (const side of ['w', 'b']) for (const slot of slots) assert.ok(def.materials(side)[slot], `${key} lacks material ${slot}`);
  }
  assert.equal(signatures.size, Object.keys(SCULPTED_SETS).length * 6, 'two sets share a piece shape');
});
