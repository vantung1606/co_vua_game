import { SESSION_COOKIE_NAME, buildSessionCookie, parseCookies } from '../modules/auth.js';
import { EconomyError } from '../modules/economy.js';
import { createRateLimiter } from '../security.js';
import { readJsonBody, sendJson } from './http.js';

const MINUTE = 60_000;

export function sessionTokenFrom(req) {
  const cookies = parseCookies(req.headers.cookie);
  if (cookies[SESSION_COOKIE_NAME]) return cookies[SESSION_COOKIE_NAME];
  const auth = req.headers.authorization;
  return typeof auth === 'string' && auth.startsWith('Bearer ') ? auth.slice(7).trim() : null;
}

/**
 * Account, shop and inventory endpoints.
 *
 * `/api/...` answers with the envelope { success, data, meta } / { success, error }.
 * `/api/v1/...` is the original contract (bare payload, { error, message }) and stays
 * available for clients that already use it.
 *
 * @returns {(ctx: { req, res, url, pathname, ip, secure }) => Promise<boolean>} true when handled
 */
export function createAccountRoutes({ auth, shop, logger }) {
  const limits = {
    register: createRateLimiter({ maxRequests: 12, windowMs: 5 * MINUTE }),
    login: createRateLimiter({ maxRequests: 12, windowMs: 5 * MINUTE }),
    // Independent of the address, which a client behind a proxy can forge.
    loginAccount: createRateLimiter({ maxRequests: 40, windowMs: 15 * MINUTE }),
    loginIp: createRateLimiter({ maxRequests: 60, windowMs: 5 * MINUTE }),
    reset: createRateLimiter({ maxRequests: 6, windowMs: 15 * MINUTE }),
    write: createRateLimiter({ maxRequests: 60, windowMs: MINUTE }),
  };
  const throttle = (name, key) => {
    if (!limits[name].allow(key)) {
      throw new EconomyError('RATE_LIMITED', 'Bạn thao tác quá nhanh, vui lòng chờ một lát rồi thử lại.', 429);
    }
  };
  const requireUser = async (ctx) => {
    const account = await auth.accountFromToken(ctx.token);
    if (!account) throw new EconomyError('UNAUTHORIZED', 'Vui lòng đăng nhập.', 401);
    return account;
  };
  const requireWriter = async (ctx) => {
    const account = await requireUser(ctx);
    throttle('write', `u:${account.id}`);
    return account;
  };
  const signedIn = (ctx, status, result) => ({
    status,
    data: { user: result.user },
    cookie: buildSessionCookie(result.sessionToken, { secure: ctx.secure, remember: result.remember }),
  });
  const clearCookie = (ctx) => buildSessionCookie('', { secure: ctx.secure, clear: true });

  const register = async (ctx) => {
    throttle('register', ctx.ip);
    const result = await auth.register(await ctx.body());
    logger.info('auth_register', { userId: result.user.id });
    return signedIn(ctx, 201, result);
  };
  const login = async (ctx) => {
    const body = await ctx.body();
    throttle('loginIp', ctx.ip);
    const identifier = String(body.login ?? body.username ?? '').trim().toLowerCase().slice(0, 254);
    throttle('login', `${ctx.ip}:${identifier}`);
    throttle('loginAccount', identifier);
    const result = await auth.login(body);
    logger.info('auth_login', { userId: result.user.id });
    return signedIn(ctx, 200, result);
  };
  const logout = async (ctx) => {
    await auth.logout(ctx.token);
    return { data: { ok: true }, cookie: clearCookie(ctx) };
  };
  const refresh = async (ctx) => {
    throttle('write', `ip:${ctx.ip}`);
    return signedIn(ctx, 200, await auth.refresh(ctx.token));
  };
  const forgot = async (ctx) => {
    throttle('reset', ctx.ip);
    await auth.requestPasswordReset(await ctx.body());
    return { status: 202, data: { message: 'Nếu email này có tài khoản, liên kết đặt lại mật khẩu đã được gửi.' } };
  };
  const reset = async (ctx) => {
    throttle('reset', ctx.ip);
    await auth.resetPassword(await ctx.body());
    return { data: { ok: true }, cookie: clearCookie(ctx) };
  };
  const me = async (ctx) => {
    const user = await auth.profile(ctx.token);
    if (!user) throw new EconomyError('UNAUTHORIZED', 'Chưa đăng nhập.', 401);
    return { data: { user } };
  };
  const updateProfile = async (ctx) => {
    const account = await requireWriter(ctx);
    return { data: { user: await auth.updateProfile(account, await ctx.body()) } };
  };
  const products = async (ctx) => {
    const account = await auth.accountFromToken(ctx.token);
    return { data: { items: await shop.listProducts(account?.id, { category: ctx.url.searchParams.get('category') }) } };
  };
  const product = async (ctx) => {
    const account = await auth.accountFromToken(ctx.token);
    return { data: { item: await shop.getProduct(account?.id, ctx.params.id) } };
  };
  const categories = async () => ({ data: { categories: await shop.listCategories() } });
  const purchase = async (ctx) => {
    const account = await requireWriter(ctx);
    const body = await ctx.body();
    const receipt = await shop.purchase({
      userId: account.id,
      itemId: body.itemId,
      idempotencyKey: ctx.req.headers['idempotency-key'] || body.idempotencyKey,
    });
    logger.info('shop_purchase', { userId: account.id, itemId: receipt.itemId, duplicate: receipt.duplicate });
    return { status: receipt.duplicate ? 200 : 201, data: receipt };
  };
  const transactions = async (ctx) => {
    const account = await requireUser(ctx);
    const { transactions: rows, meta } = await shop.listTransactions(account.id, Object.fromEntries(ctx.url.searchParams));
    return { data: { transactions: rows }, meta };
  };
  const inventory = async (ctx) => {
    const account = await requireUser(ctx);
    return { data: await shop.getInventory(account.id, ctx.params.category) };
  };
  const equip = async (ctx) => {
    const account = await requireWriter(ctx);
    return { data: { equipped: await shop.equip({ userId: account.id, itemId: (await ctx.body()).itemId }) } };
  };
  const unequip = async (ctx) => {
    const account = await requireWriter(ctx);
    return { data: { equipped: await shop.unequip({ userId: account.id, slot: (await ctx.body()).slot }) } };
  };
  const wallet = async (ctx) => ({ data: await shop.getWallet((await requireUser(ctx)).id) });
  const daily = async (ctx) => ({ data: await shop.claimDaily((await requireWriter(ctx)).id) });
  const legacyWallet = async (ctx) => {
    const account = await requireUser(ctx);
    const { transactions: rows } = await shop.listTransactions(account.id);
    return { data: { ...(await shop.getWallet(account.id)), transactions: rows } };
  };

  const routes = new Map(Object.entries({
    'POST /auth/register': register,
    'POST /auth/login': login,
    'POST /auth/logout': logout,
    'POST /auth/refresh': refresh,
    'POST /auth/forgot-password': forgot,
    'POST /auth/reset-password': reset,
    'GET /auth/me': me,
    'GET /profile': me,
    'PUT /profile': updateProfile,
    'GET /shop/products': products,
    'GET /shop/products/:id': product,
    'GET /shop/categories': categories,
    'POST /shop/purchase': purchase,
    'GET /shop/transactions': transactions,
    'GET /inventory': inventory,
    'GET /inventory/:category': inventory,
    'POST /inventory/equip': equip,
    'POST /inventory/unequip': unequip,
    'GET /wallet': wallet,
    'POST /wallet/daily': daily,
  }));
  const legacy = new Map(Object.entries({
    'POST /auth/register': register,
    'POST /auth/login': login,
    'POST /auth/logout': logout,
    'GET /users/me': me,
    'GET /catalog': products,
    'GET /wallet': legacyWallet,
    'POST /shop/purchases': purchase,
    'GET /inventory': inventory,
    'POST /inventory/equip': equip,
  }));
  const PARAM_ROUTES = [
    [/^GET \/shop\/products\/([a-z0-9_]{1,64})$/, 'GET /shop/products/:id', 'id'],
    [/^GET \/inventory\/([a-z_]{1,24})$/, 'GET /inventory/:category', 'category'],
  ];

  function match(method, pathname) {
    const isV1 = pathname.startsWith('/api/v1/');
    const path = `${method} ${pathname.slice(isV1 ? 7 : 4)}`;
    const table = isV1 ? legacy : routes;
    if (table.has(path)) return { handler: table.get(path), params: {}, isV1 };
    if (isV1) return null;
    for (const [pattern, key, name] of PARAM_ROUTES) {
      const hit = pattern.exec(path);
      if (hit) return { handler: table.get(key), params: { [name]: hit[1] }, isV1 };
    }
    return null;
  }

  async function handle({ req, res, url, pathname, ip, secure }) {
    const found = match(req.method, pathname);
    if (!found) return false;
    const { handler, params, isV1 } = found;
    const ctx = { req, url, params, ip, secure, token: sessionTokenFrom(req), body: () => readJsonBody(req) };
    try {
      const { status = 200, data, meta, cookie } = await handler(ctx);
      if (cookie) res.setHeader('Set-Cookie', cookie);
      sendJson(res, status, isV1 ? data : { success: true, data, ...(meta && { meta }) });
    } catch (err) {
      if (!(err instanceof EconomyError)) throw err;
      const { code, message, status, field } = err;
      sendJson(res, status, isV1
        ? { error: code, message }
        : { success: false, error: { code, message, ...(field && { field }) } });
    }
    return true;
  }

  handle.prune = (now) => Object.values(limits).forEach((l) => l.prune(now));
  return handle;
}
