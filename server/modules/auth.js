import crypto from 'node:crypto';
import { promisify } from 'node:util';
import { hashPlayerToken, isValidPlayerToken } from '../security.js';
import { deriveProgress } from './economy.js';

export const SESSION_COOKIE_NAME = 'steppe_session';
export const SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1000;
export const SHORT_SESSION_TTL_MS = 24 * 60 * 60 * 1000;
export const RESET_TOKEN_TTL_MS = 30 * 60 * 1000;

const USERNAME_RE = /^[a-z0-9_]{3,24}$/;
const EMAIL_RE = /^[^\s@"<>(),;:\\[\]]+@[a-z0-9-]+(\.[a-z0-9-]+)+$/;
const SCRYPT_KEYLEN = 64;
const COMMON_PASSWORDS = new Set([
  'password', 'password1', 'password123', '12345678', '123456789', '1234567890',
  'qwerty123', 'iloveyou1', 'matkhau123', 'abc12345', '11111111a', 'admin123',
]);
const scryptAsync = promisify(crypto.scrypt);

const invalid = (field, message) => ({ ok: false, code: 'VALIDATION_ERROR', field, message });

export function normalizeUsername(raw) {
  return String(raw ?? '').trim().toLowerCase();
}

export function normalizeEmail(raw) {
  return String(raw ?? '').trim().toLowerCase();
}

export function validateEmail(raw) {
  const email = normalizeEmail(raw);
  if (email.length > 254 || !EMAIL_RE.test(email)) return invalid('email', 'Địa chỉ email không đúng định dạng.');
  return { ok: true, email };
}

export function validatePassword(raw, { username = '', email = '' } = {}) {
  const password = typeof raw === 'string' ? raw : '';
  if (password.length < 8 || password.length > 128) return invalid('password', 'Mật khẩu phải từ 8 đến 128 ký tự.');
  if (!/\p{L}/u.test(password) || !/[\d\W_]/u.test(password)) {
    return invalid('password', 'Mật khẩu cần có chữ cái và ít nhất một số hoặc ký hiệu.');
  }
  const lower = password.toLowerCase();
  if (COMMON_PASSWORDS.has(lower) || (username && lower.includes(username)) || (email && lower === email)) {
    return invalid('password', 'Mật khẩu quá dễ đoán, hãy chọn mật khẩu khác.');
  }
  return { ok: true, password };
}

export function cleanDisplayName(raw) {
  return String(raw ?? '').replace(/[\p{Cc}\p{Cf}]/gu, '').trim().slice(0, 28);
}

export function validateRegistration({ username, email, password, displayName, acceptTerms }) {
  const normUser = normalizeUsername(username);
  if (!USERNAME_RE.test(normUser)) {
    return invalid('username', 'Tên đăng nhập gồm 3–24 ký tự: chữ không dấu, số, gạch dưới.');
  }
  const mail = validateEmail(email);
  if (!mail.ok) return mail;
  const pwd = validatePassword(password, { username: normUser, email: mail.email });
  if (!pwd.ok) return pwd;
  if (acceptTerms !== true) return invalid('acceptTerms', 'Bạn cần đồng ý điều khoản để tạo tài khoản.');
  return {
    ok: true,
    username: normUser,
    email: mail.email,
    password: pwd.password,
    displayName: cleanDisplayName(displayName) || normUser,
  };
}

/** Async so a burst of logins cannot block the event loop that also drives live matches. */
export async function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = await scryptAsync(String(password), salt, SCRYPT_KEYLEN);
  return `scrypt:${salt}:${derived.toString('hex')}`;
}

export async function verifyPassword(password, storedHash) {
  if (typeof storedHash !== 'string' || !storedHash.startsWith('scrypt:')) return false;
  const [, salt, hexHash, ...rest] = storedHash.split(':');
  if (!salt || !hexHash || rest.length > 0) return false;
  const expected = Buffer.from(hexHash, 'hex');
  if (expected.length !== SCRYPT_KEYLEN) return false;
  const actual = await scryptAsync(String(password), salt, expected.length);
  return crypto.timingSafeEqual(expected, actual);
}

export function generateSessionToken() {
  return crypto.randomBytes(32).toString('base64url');
}

export function hashSessionToken(token) {
  return crypto.createHash('sha256').update('steppe:session:v1:').update(String(token || '')).digest('hex');
}

export function hashResetToken(token) {
  return crypto.createHash('sha256').update('steppe:reset:v1:').update(String(token || '')).digest('hex');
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

/** Without `remember` the cookie has no Max-Age and disappears with the browser session. */
export function buildSessionCookie(token, { secure = false, clear = false, remember = true } = {}) {
  const parts = [
    `${SESSION_COOKIE_NAME}=${clear ? '' : encodeURIComponent(token)}`,
    'Path=/',
    'HttpOnly',
    'SameSite=Lax',
  ];
  if (clear) parts.push('Max-Age=0');
  else if (remember) parts.push(`Max-Age=${Math.floor(SESSION_TTL_MS / 1000)}`);
  if (secure) parts.push('Secure');
  return parts.join('; ');
}

export function deriveUserPlayerId(username, guestPlayerToken) {
  // A guest's secret token carries their match record into the new account.
  if (isValidPlayerToken(guestPlayerToken)) return hashPlayerToken(guestPlayerToken);
  return crypto
    .createHash('sha256')
    .update(`steppe:user:${username}:${crypto.randomBytes(16).toString('hex')}`)
    .digest('hex');
}

/** The only shape of a user that ever leaves the server: no hash, no player_id. */
export function toPublicProfile(user, wallet, equipped) {
  const stats = {
    wins: Number(user.wins) || 0,
    losses: Number(user.losses) || 0,
    draws: Number(user.draws) || 0,
  };
  return {
    id: String(user.id),
    username: user.username,
    email: user.email || null,
    displayName: user.display_name,
    walletBalance: wallet.gold,
    wallet: { gold: wallet.gold, gem: wallet.gem },
    ...stats,
    progress: deriveProgress(stats),
    equipped,
    createdAt: user.created_at || null,
  };
}
