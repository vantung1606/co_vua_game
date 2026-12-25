import crypto from 'node:crypto';
import path from 'node:path';

const DEFAULT_DEV_ORIGINS = [
  'http://localhost:5175',
  'http://127.0.0.1:5175',
  'http://localhost:4175',
  'http://127.0.0.1:4175',
  'http://localhost:8080',
  'http://127.0.0.1:8080',
];

const DEFAULT_PROD_ORIGINS = [
  'https://chessorax.online',
  'https://www.chessorax.online',
];

const TOKEN_RE = /^[A-Za-z0-9_-]{24,128}$/;
const HOST_RE = /^[a-zA-Z0-9._\-[\]:]+$/;
const STATIC_EXT_RE = /\.[a-z0-9]{1,8}$/i;

export function generatePlayerToken() {
  return crypto.randomBytes(32).toString('base64url');
}

export function isValidPlayerToken(token) {
  return typeof token === 'string' && TOKEN_RE.test(token);
}

/**
 * Hash a high-entropy secret player token into a 64-char hex digest that fits
 * the existing `players.player_id VARCHAR(64)` column without a schema change.
 */
export function hashPlayerToken(token) {
  if (!isValidPlayerToken(token)) {
    throw new TypeError('Invalid player token');
  }
  return crypto.createHash('sha256').update('steppe:player:v1:').update(token).digest('hex');
}

export function safeEqualString(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string') return false;
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

export function makeSecureRoomCode(alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789', length = 6) {
  let out = '';
  for (let i = 0; i < length; i++) {
    out += alphabet[crypto.randomInt(0, alphabet.length)];
  }
  return out;
}

export function parseRequestUrl(rawUrl, hostHeader) {
  if (typeof rawUrl !== 'string' || !rawUrl.startsWith('/') || rawUrl.startsWith('//')) {
    return null;
  }
  const safeHost = typeof hostHeader === 'string' && hostHeader.trim() ? hostHeader.trim() : 'localhost';
  if (!HOST_RE.test(safeHost)) {
    return null;
  }
  let parsed;
  try {
    parsed = new URL(rawUrl, `http://${safeHost}`);
  } catch {
    return null;
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    return null;
  }
  let decodedPathname;
  try {
    decodedPathname = decodeURIComponent(parsed.pathname);
  } catch {
    return null;
  }
  if (decodedPathname.includes('\0')) {
    return null;
  }
  return { url: parsed, pathname: decodedPathname };
}

export function parseAllowedOrigins(envValue = process.env.ALLOWED_ORIGINS, nodeEnv = process.env.NODE_ENV) {
  const configured = String(envValue || '')
    .split(',')
    .map((s) => s.trim().replace(/\/+$/, ''))
    .filter(Boolean);
  if (configured.length > 0) {
    return new Set(configured);
  }
  const defaults = nodeEnv === 'production'
    ? DEFAULT_PROD_ORIGINS
    : [...DEFAULT_PROD_ORIGINS, ...DEFAULT_DEV_ORIGINS];
  return new Set(defaults);
}

export function isOriginAllowed(origin, hostHeader, allowedOrigins) {
  if (!origin) return true; // Non-browser clients (healthchecks, curl, CLI) do not send Origin
  if (typeof origin !== 'string') return false;
  const normalized = origin.trim().replace(/\/+$/, '');
  if (!normalized || normalized === 'null') return false;
  let originUrl;
  try {
    originUrl = new URL(normalized);
  } catch {
    return false;
  }
  if (originUrl.protocol !== 'http:' && originUrl.protocol !== 'https:') {
    return false;
  }
  if (allowedOrigins && allowedOrigins.has(originUrl.origin)) {
    return true;
  }
  const safeHost = typeof hostHeader === 'string' ? hostHeader.trim().toLowerCase() : '';
  return Boolean(safeHost && originUrl.host.toLowerCase() === safeHost);
}

/**
 * Resolve a static file path strictly inside `distDir`.
 * Returns { status: 'file', filePath } | { status: 'spa', filePath } | { status: 'forbidden' } | { status: 'not_found' }.
 */
export function resolveStaticPath(distDir, decodedPathname, existsSync, isDirectory) {
  const baseDir = path.resolve(distDir);
  if (typeof decodedPathname !== 'string' || decodedPathname.includes('\0')) {
    return { status: 'forbidden' };
  }
  const slashPath = decodedPathname.replace(/\\/g, '/');
  const rawSegments = slashPath.split('/').filter(Boolean);
  if (rawSegments.some((seg) => seg === '..' || seg.startsWith('.'))) {
    return { status: 'forbidden' };
  }
  const posixNorm = path.posix.normalize(slashPath);
  const rel = posixNorm.replace(/^\/+/, '');
  const segments = rel ? rel.split('/') : [];
  if (segments.some((seg) => seg === '..' || seg.startsWith('.'))) {
    return { status: 'forbidden' };
  }
  const candidate = path.resolve(baseDir, rel || 'index.html');
  if (candidate !== baseDir && !candidate.startsWith(baseDir + path.sep)) {
    return { status: 'forbidden' };
  }
  if (existsSync(candidate) && !isDirectory(candidate)) {
    return { status: 'file', filePath: candidate };
  }
  const lastSegment = segments[segments.length - 1] || '';
  if (lastSegment && STATIC_EXT_RE.test(lastSegment)) {
    return { status: 'not_found' };
  }
  return { status: 'spa', filePath: path.join(baseDir, 'index.html') };
}

export function sanitizeRoomPublicRecord(room) {
  if (!room) return null;
  return {
    code: room.code,
    status: room.status,
    visibility: room.visibility,
    time_limit_sec: Number(room.time_limit_sec) || 0,
    time_inc_sec: Number(room.time_inc_sec) || 0,
    fen: room.fen,
    turn: room.turn,
    white_name: room.white_name || null,
    black_name: room.black_name || null,
    white_ms: Number(room.white_ms) || 0,
    black_ms: Number(room.black_ms) || 0,
    winner_color: room.winner_color || null,
    end_reason: room.end_reason || null,
    created_at: room.created_at || null,
    updated_at: room.updated_at || null,
  };
}

export function sanitizeMovePublicRecord(move) {
  return {
    ply: move.ply,
    color: move.color,
    from_sq: move.from_sq,
    to_sq: move.to_sq,
    promotion: move.promotion || null,
    san: move.san,
    fen_after: move.fen_after,
    played_at: move.played_at || null,
  };
}

export function sanitizeRoomDetail(data) {
  if (!data || !data.room) return null;
  return {
    room: sanitizeRoomPublicRecord(data.room),
    moves: Array.isArray(data.moves) ? data.moves.map(sanitizeMovePublicRecord) : [],
  };
}

export function sanitizeMatchPublic(match) {
  return {
    id: match.id,
    room_code: match.room_code,
    white_name: match.white_name,
    black_name: match.black_name,
    winner_color: match.winner_color || null,
    end_reason: match.end_reason,
    total_moves: Number(match.total_moves) || 0,
    time_control: match.time_control || '∞',
    finished_at: match.finished_at || null,
  };
}

export function sanitizeLeaderboardPlayer(player) {
  return {
    display_name: player.display_name,
    wins: Number(player.wins) || 0,
    losses: Number(player.losses) || 0,
    draws: Number(player.draws) || 0,
    last_seen_at: player.last_seen_at || null,
  };
}

export function createRateLimiter({ maxRequests, windowMs }) {
  const buckets = new Map(); // key -> number[] timestamps

  function allow(key, now = Date.now()) {
    const cutoff = now - windowMs;
    let hits = buckets.get(key);
    if (!hits) {
      hits = [];
      buckets.set(key, hits);
    }
    while (hits.length > 0 && hits[0] <= cutoff) {
      hits.shift();
    }
    if (hits.length >= maxRequests) {
      return false;
    }
    hits.push(now);
    return true;
  }

  function prune(now = Date.now()) {
    const cutoff = now - windowMs;
    for (const [key, hits] of buckets.entries()) {
      while (hits.length > 0 && hits[0] <= cutoff) {
        hits.shift();
      }
      if (hits.length === 0) {
        buckets.delete(key);
      }
    }
  }

  return { allow, prune };
}

export function setSecurityHeaders(res) {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('X-Frame-Options', 'DENY');
}
