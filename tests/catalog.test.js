import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { CATALOG_ITEMS } from '../server/modules/catalog.js';
import { EQUIP_SLOTS, STARTER_EQUIPMENT } from '../server/modules/economy.js';
import { buildCatalogSeedSql } from '../tools/catalog_sql.mjs';

const active = (slot) => CATALOG_ITEMS.filter((i) => i.slot === slot && i.is_active);

test('migration 004 seeds exactly the catalog the JSON store uses', () => {
  const sql = fs.readFileSync('server/db/migrations/004_cosmetics_accounts.sql', 'utf8').replace(/\r\n/g, '\n');
  assert.ok(sql.includes(buildCatalogSeedSql()), 'run: node tools/catalog_sql.mjs and ship the change as a new migration');
});

test('catalog covers every category, with ten free chess sets and one starter per slot', () => {
  assert.equal(new Set(CATALOG_ITEMS.map((i) => i.item_id)).size, CATALOG_ITEMS.length);
  assert.equal(active('chess_set').length, 10);
  assert.ok(active('chess_set').every((i) => i.is_default && i.price_coins === 0));
  for (const slot of ['character', 'board', 'arena', 'environment']) assert.ok(active(slot).length >= 10, slot);
  assert.deepEqual(Object.keys(STARTER_EQUIPMENT).sort(), [...EQUIP_SLOTS].sort());
  for (const b of active('bundle')) {
    for (const id of b.metadata.items) assert.ok(CATALOG_ITEMS.some((i) => i.item_id === id && i.is_active), `${b.item_id}: ${id}`);
  }
});

test('every product on sale has its own thumbnail file', () => {
  const sold = CATALOG_ITEMS.filter((i) => i.is_active);
  const sizes = sold.map((i) => {
    assert.equal(i.thumbnail_url, `/thumbs/${i.item_id}.webp`);
    return fs.readFileSync(`public${i.thumbnail_url}`).toString('base64');
  });
  assert.equal(new Set(sizes).size, sold.length, 'two products share the same picture');
});
