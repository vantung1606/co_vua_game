/** A failed request, with the server's code and (for forms) the field it concerns. */
export class ApiError extends Error {
  constructor(message, { code = 'NETWORK', status = 0, field = null } = {}) {
    super(message);
    this.code = code;
    this.status = status;
    this.field = field;
  }
}

const OFFLINE = 'Không kết nối được máy chủ. Kiểm tra mạng rồi thử lại.';

async function request(method, path, { body, headers = {}, timeout = 12_000 } = {}) {
  let res;
  try {
    res = await fetch(`/api${path}`, {
      method,
      credentials: 'same-origin',
      headers: { ...(method !== 'GET' && { 'Content-Type': 'application/json' }), ...headers },
      ...(method !== 'GET' && { body: JSON.stringify(body ?? {}) }),
      signal: AbortSignal.timeout(timeout),
    });
  } catch {
    throw new ApiError(OFFLINE);
  }
  const payload = await res.json().catch(() => null);
  if (!payload || res.status === 502 || res.status === 504) throw new ApiError(OFFLINE, { status: res.status });
  if (!res.ok) {
    const { code, message, field } = typeof payload.error === 'object' ? payload.error : { code: payload.error, message: payload.message };
    throw new ApiError(message || 'Máy chủ gặp lỗi, vui lòng thử lại.', { code, status: res.status, field });
  }
  return payload;
}

const get = (path, opts) => request('GET', path, opts);
const post = (path, body, headers) => request('POST', path, { body, headers });
const data = (promise) => promise.then((r) => r.data);

export const api = {
  health: () => get('/health', { timeout: 6000 }),
  me: () => data(get('/auth/me')).then((d) => d.user),
  register: (form) => data(post('/auth/register', form)).then((d) => d.user),
  login: (form) => data(post('/auth/login', form)).then((d) => d.user),
  logout: () => post('/auth/logout'),
  forgotPassword: (email) => data(post('/auth/forgot-password', { email })),
  resetPassword: (token, password) => data(post('/auth/reset-password', { token, password })),
  updateProfile: (change) => data(request('PUT', '/profile', { body: change })).then((d) => d.user),
  products: () => data(get('/shop/products')).then((d) => d.items),
  purchase: (itemId, key) => data(post('/shop/purchase', { itemId }, { 'Idempotency-Key': key })),
  transactions: (query) => get(`/shop/transactions?${new URLSearchParams(query)}`).then(({ data: d, meta }) => ({ rows: d.transactions, meta })),
  equip: (itemId) => data(post('/inventory/equip', { itemId })).then((d) => d.equipped),
  unequip: (slot) => data(post('/inventory/unequip', { slot })).then((d) => d.equipped),
  wallet: () => data(get('/wallet')),
  claimDaily: () => data(post('/wallet/daily')),
};
