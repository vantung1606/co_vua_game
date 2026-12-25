import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import zlib from 'node:zlib';
import { createGzipCache, fileTag } from '../server/staticFiles.js';

test('gzip cache: one copy per file version, bounded size, failures not kept', async (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'steppe-static-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const file = (name, text) => {
    const p = path.join(dir, name);
    fs.writeFileSync(p, text);
    return p;
  };
  const cache = createGzipCache(200);
  const a = file('a.js', 'thao nguyen '.repeat(50));
  const first = cache.get(a, 'v1');
  assert.equal(cache.get(a, 'v1'), first, 'same version is compressed once');
  assert.equal(zlib.gunzipSync(await first).toString(), 'thao nguyen '.repeat(50));

  fs.writeFileSync(a, 'moi');
  assert.equal(zlib.gunzipSync(await cache.get(a, 'v2')).toString(), 'moi');

  for (let i = 0; i < 12; i++) await cache.get(file(`${i}.js`, `noi dung ${i}`), 'v1');
  assert.ok(cache.size <= 200, `kept ${cache.size} bytes`);

  const late = path.join(dir, 'late.js');
  await assert.rejects(cache.get(late, 'v1'));
  file('late.js', 'co roi');
  assert.equal(zlib.gunzipSync(await cache.get(late, 'v1')).toString(), 'co roi');
  assert.notEqual(fileTag({ size: 1, mtimeMs: 1 }), fileTag({ size: 1, mtimeMs: 2 }));
});
