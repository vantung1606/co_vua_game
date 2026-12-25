import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const MANIFEST_PATH = path.join(ROOT, 'public', 'models', 'manifest.json');

const manifest = JSON.parse(fs.readFileSync(MANIFEST_PATH, 'utf8'));
const errors = [];
const warnings = [];
let totalVerifiedBytes = 0;
const counted = new Set();

const REQUIRED_PIECES = ['p', 'r', 'n', 'b', 'q', 'k'];

for (const faction of manifest.factions || []) {
  if (faction.status === 'pending_assets') {
    warnings.push(`[PENDING] ${faction.id} (${faction.name}): awaiting real licensed 3D assets.`);
    continue;
  }
  if (!faction.license || faction.license === 'TBD') {
    errors.push(`[LICENSE] ${faction.id}: missing verified license.`);
  }
  for (const role of REQUIRED_PIECES) {
    const relPath = faction.pieces?.[role];
    if (!relPath) {
      errors.push(`[MISSING_ROLE] ${faction.id}.${role} is not declared.`);
      continue;
    }
    const absPath = path.join(ROOT, relPath);
    if (!fs.existsSync(absPath)) {
      errors.push(`[MISSING_FILE] ${faction.id}.${role}: ${relPath}`);
      continue;
    }
    const size = fs.statSync(absPath).size;
    const cap = role === 'n' ? manifest.budgets.maxMountBytes : manifest.budgets.maxCharacterBytes;
    if (size > cap) {
      errors.push(`[BUDGET] ${relPath} is ${size} B (cap ${cap} B).`);
    }
    if (!counted.has(absPath)) {
      counted.add(absPath);
      totalVerifiedBytes += size;
    }
  }
}

if (totalVerifiedBytes > manifest.budgets.maxTotalProdModelsBytes) {
  errors.push(`[TOTAL_BUDGET] Verified character+mount bytes ${totalVerifiedBytes} > ${manifest.budgets.maxTotalProdModelsBytes}`);
}

for (const w of warnings) console.warn(w);
if (errors.length > 0) {
  for (const e of errors) console.error(e);
  process.exit(1);
}
console.info(`[ASSET VALIDATOR] OK — ${counted.size} unique verified GLBs, ${(totalVerifiedBytes / 1024 / 1024).toFixed(2)} MB.`);
