import { CATALOG_ITEMS } from '../server/modules/catalog.js';

const q = (v) => (v === null || v === undefined ? 'NULL' : `'${String(v).replace(/'/g, "''")}'`);

/** The INSERT that seeds catalog_items; tests compare it with migration 004 so the two never drift. */
export function buildCatalogSeedSql(items = CATALOG_ITEMS) {
  const rows = items.map((i) => `  (${[
    q(i.item_id), q(i.slot), q(i.name), q(i.description), q(i.rarity), i.price_coins, q(i.currency),
    q(i.thumbnail_url), i.sort_order, i.is_default, i.is_active, i.is_featured, `${q(JSON.stringify(i.metadata))}::jsonb`,
  ].join(', ')})`);
  return `INSERT INTO catalog_items (item_id, slot, name, description, rarity, price_coins, currency, thumbnail_url, sort_order, is_default, is_active, is_featured, metadata)
VALUES
${rows.join(',\n')}
ON CONFLICT (item_id) DO UPDATE SET
  name = EXCLUDED.name, description = EXCLUDED.description, rarity = EXCLUDED.rarity, price_coins = EXCLUDED.price_coins,
  currency = EXCLUDED.currency, thumbnail_url = EXCLUDED.thumbnail_url, sort_order = EXCLUDED.sort_order,
  is_default = EXCLUDED.is_default, is_active = EXCLUDED.is_active, is_featured = EXCLUDED.is_featured, metadata = EXCLUDED.metadata;`;
}

if (process.argv[1]?.endsWith('catalog_sql.mjs')) process.stdout.write(`${buildCatalogSeedSql()}\n`);
