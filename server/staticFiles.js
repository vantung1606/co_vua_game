import fs from 'node:fs';
import { promisify } from 'node:util';
import zlib from 'node:zlib';

const gzip = promisify(zlib.gzip);
const DEFAULT_LIMIT_BYTES = 64 * 1024 * 1024;

/**
 * Keeps gzipped copies of static files in memory. Without it every visitor
 * makes the server compress the same megabytes of models again.
 * @param {number} [limitBytes] total size kept; the oldest entries go first
 */
export function createGzipCache(limitBytes = DEFAULT_LIMIT_BYTES) {
  const entries = new Map(); // file path -> { tag, body: Promise<Buffer>, size }
  let total = 0;

  const drop = (file) => {
    total -= entries.get(file)?.size ?? 0;
    entries.delete(file);
  };

  return {
    /**
     * @param {string} file
     * @param {string} tag changes whenever the file does
     * @returns {Promise<Buffer>}
     */
    get(file, tag) {
      const known = entries.get(file);
      if (known?.tag === tag) return known.body;
      drop(file);
      const entry = { tag, size: 0, body: fs.promises.readFile(file).then((raw) => gzip(raw, { level: 6 })) };
      entries.set(file, entry);
      entry.body.then((buffer) => {
        if (entries.get(file) !== entry) return;
        entry.size = buffer.length;
        total += buffer.length;
        for (const oldest of entries.keys()) {
          if (total <= limitBytes) break;
          drop(oldest);
        }
      }, () => { if (entries.get(file) === entry) entries.delete(file); });
      return entry.body;
    },
    get size() { return total; },
  };
}

/** @param {fs.Stats} stat @returns {string} weak ETag for a file on disk */
export function fileTag(stat) {
  return `W/"${stat.size.toString(36)}-${Math.trunc(stat.mtimeMs).toString(36)}"`;
}
