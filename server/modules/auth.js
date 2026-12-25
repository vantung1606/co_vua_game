import crypto from 'node:crypto';
import { hashPlayerToken, isValidPlayerToken } from '../security.js';

export const SESSION_COOKIE_NAME = 'steppe_session';
export const SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1000;
export const STARTING_WALLET_COINS = 150;

const USERNAME_RE = /^[a-zA-Z0-9_]{3,24}$/;
const SCRYPT_KEYLEN = 64;

export function normalizeUsername(raw) {
  return String(raw || '').trim().toLowerCase();
}

export function validateCredentials({ username, password, displayName }) {
  const normUser = normalizeUsername(username);
  if (!USERNAME_RE.test(normUser)) {
    return { ok: false, code: 'VALIDATION_ERROR', message: 'Tên đăng nhập gồm 3–24 ký tự (chữ không dấu, số, gạch dưới).' };
  }
  const pwd = String(password || '');
  if (pwd.length < 8 || pwd.length > 128) {
    return { ok: false, code: 'VALIDATION_ERROR', message: 'Mật khẩu phải từ 8 đến 128 ký tự.' };
  }
  const name = String(displayName || username || normUser).trim().slice(0, 28) || normUser;
  return { ok: true, username: normUser, password: pwd, displayName: name };
}

export function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(String(password), salt, SCRYPT_KEYLEN).toString('hex');
  return `scrypt:${salt}:${derived}`;
}

export function verifyPassword(password, storedHash) {
  if (typeof storedHash !== 'string' || !storedHash.startsWith('scrypt:')) return false;
  const parts = storedHash.split(':');
  if (parts.length !== 3) return false;
  const [, salt, hexHash] = parts;
  if (!salt || !hexHash) return false;
  const expected = Buffer.from(hexHash, 'hex');
  const actual = crypto.scryptSync(String(password), salt, expected.length);
  if (expected.length !== actual.length) return false;
  return crypto.timingSafeEqual(expected, actual);
}

export function generateSessionToken() {
  return crypto.randomBytes(32).toString('base64url');
}

export function hashSessionToken(token) {
  return crypto.createHash('sha256').update('steppe:session:v1:').update(String(token || '')).digest('hex');
}

export function parseCookies(cookieHeader) {
  const out = {};
  if (!cookieHeader || typeof cookieHeader !== 'string') return out;
  for (const part of cookieHeader.split(';')) {
    const eq = part.indexOf('=');
    if (eq === -1) continue;
    const key = part.slice(0, eq).trim();
    const val = part.slice(eq + 1).trim();
    if (!key) continue;
    try {
      out[key] = decodeURIComponent(val);
    } catch {
      out[key] = val;
    }
  }
  return out;
}

export function buildSessionCookie(token, { secure = false, clear = false } = {}) {
  const maxAge = clear ? 0 : Math.floor(SESSION_TTL_MS / 1000);
  const val = clear ? '' : encodeURIComponent(token);
  const parts = [
    `${SESSION_COOKIE_NAME}=${val}`,
    'Path=/',
    'HttpOnly',
    'SameSite=Lax',
    `Max-Age=${maxAge}`,
  ];
  if (secure) parts.push('Secure');
  return parts.join('; ');
}

export function deriveUserPlayerId(username, guestPlayerToken) {
  // If guest provides a valid secret playerToken, link it so guest match stats merge seamlessly!
  if (isValidPlayerToken(guestPlayerToken)) {
    return hashPlayerToken(guestPlayerToken);
  }
  return crypto.createHash('sha256').update(`steppe:user:${username}:${crypto.randomBytes(16).toString('hex')}`).digest('hex');
}

export function sanitizeUserProfile(user, walletBalance = 0, stats = null, equipped = {}) {
  return {
    id: user.id,
    username: user.username,
    displayName: user.display_name,
    walletBalance: Number(walletBalance) || 0,
    wins: Number(stats?.wins ?? user.wins ?? 0),
    losses: Number(stats?.losses ?? user.losses ?? 0),
    draws: Number(stats?.draws ?? user.draws ?? 0),
    equipped: equipped || {},
    createdAt: user.created_at || null,
  };
}
