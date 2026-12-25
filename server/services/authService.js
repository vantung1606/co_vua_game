import {
  RESET_TOKEN_TTL_MS, SESSION_TTL_MS, SHORT_SESSION_TTL_MS,
  cleanDisplayName, deriveUserPlayerId, generateSessionToken, hashPassword, hashResetToken,
  hashSessionToken, normalizeEmail, normalizeUsername, toPublicProfile, validateEmail,
  validatePassword, validateRegistration, verifyPassword,
} from '../modules/auth.js';
import { ECONOMY, EconomyError } from '../modules/economy.js';
import { postLedgerEntry } from './ledger.js';

const badLogin = () => new EconomyError('UNAUTHORIZED', 'Sai tên đăng nhập, email hoặc mật khẩu.', 401);
const fail = (check) => new EconomyError(check.code, check.message, 400, check.field);

export class AuthService {
  constructor({ repo, shop, mailer, logger }) {
    this.repo = repo;
    this.shop = shop;
    this.mailer = mailer;
    this.logger = logger;
    // Verified against when the account does not exist, so response time gives nothing away.
    this.decoyHash = hashPassword(generateSessionToken());
  }

  async openSession(s, userId, remember) {
    const token = generateSessionToken();
    const ttl = remember ? SESSION_TTL_MS : SHORT_SESSION_TTL_MS;
    await s.insertSession({ tokenHash: hashSessionToken(token), userId, remember, expiresAt: new Date(Date.now() + ttl) });
    return token;
  }

  async profileOf(s, user) {
    return toPublicProfile(user, await s.getWallet(user.id), await this.shop.equippedFor(s, user.id));
  }

  async register(input) {
    const check = validateRegistration(input);
    if (!check.ok) throw fail(check);
    const passwordHash = await hashPassword(check.password);
    return this.repo.tx(async (s) => {
      if (await s.usernameExists(check.username)) {
        throw new EconomyError('USERNAME_TAKEN', 'Tên đăng nhập đã được sử dụng.', 409, 'username');
      }
      if (await s.emailExists(check.email)) {
        throw new EconomyError('EMAIL_TAKEN', 'Email này đã có tài khoản.', 409, 'email');
      }
      const linked = deriveUserPlayerId(check.username, input.guestPlayerToken);
      const playerId = (await s.findUserIdByPlayer(linked)) ? deriveUserPlayerId(check.username, null) : linked;
      const userId = await s.insertUser({ ...check, passwordHash, playerId });
      await s.createWallet(userId);
      const grant = (currency, amount) => postLedgerEntry(s, {
        userId, currency, amount, txType: 'starter_grant', refId: 'signup', idempotencyKey: `starter:${currency}`,
      });
      if (ECONOMY.startingGold > 0) await grant('gold', ECONOMY.startingGold);
      if (ECONOMY.startingGems > 0) await grant('gem', ECONOMY.startingGems);
      const sessionToken = await this.openSession(s, userId, true);
      return { sessionToken, remember: true, user: await this.profileOf(s, await s.findUserById(userId)) };
    });
  }

  async login({ username, login, password, remember = true }) {
    const identifier = normalizeUsername(login ?? username);
    const pwd = typeof password === 'string' ? password.slice(0, 256) : '';
    const user = identifier ? await this.repo.read((s) => s.findUserByLogin(identifier)) : null;
    const valid = await verifyPassword(pwd, user?.password_hash || (await this.decoyHash));
    if (!user || !valid) throw badLogin();
    if (user.status && user.status !== 'active') {
      throw new EconomyError('ACCOUNT_DISABLED', 'Tài khoản đang bị khóa.', 403);
    }
    return this.repo.tx(async (s) => ({
      sessionToken: await this.openSession(s, user.id, Boolean(remember)),
      remember: Boolean(remember),
      user: await this.profileOf(s, user),
    }));
  }

  /** @returns {Promise<object|null>} raw account row, or null when the session is missing, revoked or expired */
  async accountFromToken(rawToken) {
    if (!rawToken) return null;
    return this.repo.read(async (s) => {
      const found = await s.findSession(hashSessionToken(rawToken));
      if (!found || found.revoked_at || new Date(found.expires_at).getTime() <= Date.now()) return null;
      const user = await s.findUserById(found.user_id);
      if (!user || (user.status && user.status !== 'active')) return null;
      return { ...user, remember: Boolean(found.remember) };
    });
  }

  async profile(rawToken) {
    const user = await this.accountFromToken(rawToken);
    return user ? this.repo.read((s) => this.profileOf(s, user)) : null;
  }

  async refresh(rawToken) {
    const user = await this.accountFromToken(rawToken);
    if (!user) throw new EconomyError('UNAUTHORIZED', 'Phiên đăng nhập đã hết hạn.', 401);
    return this.repo.tx(async (s) => {
      await s.revokeSession(hashSessionToken(rawToken));
      return {
        sessionToken: await this.openSession(s, user.id, user.remember),
        remember: user.remember,
        user: await this.profileOf(s, user),
      };
    });
  }

  async logout(rawToken) {
    if (rawToken) await this.repo.tx((s) => s.revokeSession(hashSessionToken(rawToken)));
  }

  async updateProfile(account, { displayName, email, currentPassword }) {
    const changes = {};
    if (displayName !== undefined) {
      const name = cleanDisplayName(displayName);
      if (name.length < 2) throw new EconomyError('VALIDATION_ERROR', 'Tên hiển thị cần ít nhất 2 ký tự.', 400, 'displayName');
      changes.displayName = name;
    }
    if (email !== undefined && normalizeEmail(email) !== (account.email || '')) {
      const mail = validateEmail(email);
      if (!mail.ok) throw fail(mail);
      if (!(await verifyPassword(currentPassword, account.password_hash))) {
        throw new EconomyError('WRONG_PASSWORD', 'Mật khẩu hiện tại không đúng.', 403, 'currentPassword');
      }
      changes.email = mail.email;
    }
    return this.repo.tx(async (s) => {
      if (changes.email && (await s.emailExists(changes.email))) {
        throw new EconomyError('EMAIL_TAKEN', 'Email này đã có tài khoản.', 409, 'email');
      }
      await s.updateUser(account, changes);
      return this.profileOf(s, await s.findUserById(account.id));
    });
  }

  /** Resolves identically whether or not the address exists; mail goes out in the background. */
  async requestPasswordReset({ email }) {
    const mail = validateEmail(email);
    if (!mail.ok) throw fail(mail);
    void this.issueReset(mail.email).catch((err) => this.logger.error('reset_mail_failed', { message: err.message }));
  }

  async issueReset(email) {
    const user = await this.repo.read((s) => s.findUserByLogin(email));
    if (!user || user.email !== email) return;
    const token = generateSessionToken();
    await this.repo.tx((s) => s.replaceResetToken({
      userId: user.id, tokenHash: hashResetToken(token), expiresAt: new Date(Date.now() + RESET_TOKEN_TTL_MS),
    }));
    await this.mailer.sendPasswordReset({ to: email, displayName: user.display_name, token });
  }

  async resetPassword({ token, password }) {
    const check = validatePassword(password);
    if (!check.ok) throw fail(check);
    const passwordHash = await hashPassword(check.password);
    await this.repo.tx(async (s) => {
      const userId = await s.consumeResetToken(hashResetToken(token));
      if (!userId) {
        throw new EconomyError('INVALID_RESET_TOKEN', 'Liên kết đã hết hạn hoặc đã được dùng. Hãy yêu cầu liên kết mới.', 400);
      }
      await s.setPassword(userId, passwordHash);
      await s.revokeAllSessions(userId);
    });
  }
}
