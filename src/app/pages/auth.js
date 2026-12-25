import { h, fill } from '../dom.js';
import { icon } from '../icons.js';
import { sheetPage } from '../parts/shell.js';
import { button, iconButton, whileBusy } from '../parts/ui.js';

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Same rules the server applies, so mistakes show before anything is sent. */
export const rules = {
  username: (v) => (/^[a-zA-Z0-9_]{3,24}$/.test(v.trim()) ? '' : 'Gồm 3 đến 24 ký tự: chữ không dấu, số, gạch dưới.'),
  email: (v) => (EMAIL.test(v.trim()) ? '' : 'Địa chỉ email chưa đúng, ví dụ: ten@gmail.com.'),
  password: (v) => (v.length < 8 ? 'Cần ít nhất 8 ký tự.' : /\p{L}/u.test(v) && /[\d\W_]/u.test(v) ? '' : 'Cần có chữ cái và ít nhất một số hoặc ký hiệu.'),
};

/** 0 to 4, only a hint next to the field; the server decides what it accepts. */
export function passwordStrength(value) {
  if (value.length < 8) return value ? 1 : 0;
  const kinds = [/\p{Ll}/u, /\p{Lu}/u, /\d/, /[^\p{L}\d]/u].filter((r) => r.test(value)).length;
  return Math.min(4, 1 + (value.length >= 12) + (kinds >= 2) + (kinds >= 3));
}

function field({ name, label, type = 'text', hint, value = '', ...attrs }) {
  const error = h('small.error', { id: `${name}-error`, role: 'alert' });
  const input = h('input', { name, type, value, id: `field-${name}`, 'aria-describedby': `${name}-error`, ...attrs });
  const toggle = type === 'password' && iconButton('eye', 'Hiện mật khẩu', () => {
    const show = input.type === 'password';
    input.type = show ? 'text' : 'password';
    toggle.setAttribute('aria-label', show ? 'Ẩn mật khẩu' : 'Hiện mật khẩu');
    fill(toggle, icon(show ? 'eyeOff' : 'eye'));
  });
  const el = h('div.field', {}, h('label', { for: `field-${name}` }, label), h('div.input', {}, input, toggle), hint && h('small', {}, hint), error);
  return {
    el, input,
    get value() { return input.value; },
    setError(message) {
      error.textContent = message || '';
      input.setAttribute('aria-invalid', String(Boolean(message)));
    },
  };
}

/**
 * Validates, sends once, and puts the server's complaint under the field it is about.
 * @param {{ fields: Record<string, object>, checks: Record<string, () => string>, label: string, send(): Promise<void>, extra?: Node[] }} o
 */
function form({ fields, checks, label, send, before = [], extra = [] }) {
  const problem = h('p.form-error', { role: 'alert', hidden: true });
  const submit = button(label, { type: 'submit', variant: 'primary wide' });
  const fail = (message) => {
    problem.textContent = message;
    problem.hidden = !message;
  };
  for (const [name, f] of Object.entries(fields)) {
    f.input.addEventListener('blur', () => f.value && f.setError(checks[name]?.()));
    f.input.addEventListener('input', () => f.setError(''));
  }
  return h('form', {
    novalidate: true,
    onsubmit: (e) => {
      e.preventDefault();
      fail('');
      const bad = Object.keys(checks).filter((name) => {
        const message = checks[name]();
        fields[name].setError(message);
        return message;
      });
      if (bad.length) {
        fields[bad[0]].input.focus();
        return;
      }
      void whileBusy(submit, send).catch((err) => {
        if (err.field && fields[err.field]) {
          fields[err.field].setError(err.message);
          fields[err.field].input.focus();
        } else fail(err.message || 'Có lỗi xảy ra, vui lòng thử lại.');
      });
    },
  }, Object.values(fields).map((f) => f.el), before, problem, submit, extra);
}

const checkbox = (name, ...label) => {
  const input = h('input', { type: 'checkbox', name });
  const error = h('small.error', { role: 'alert' });
  return { el: h('div.field', {}, h('label.check', {}, input, h('span', {}, label)), error), input, get value() { return input.checked; }, setError: (m) => { error.textContent = m || ''; } };
};

/** Only paths inside the game are accepted as a return address. */
const nextPath = (query) => {
  const next = query.get('next') || '/';
  return /^\/(?![/\\])[\w/?=&-]*$/.test(next) ? next : '/';
};

const swap = (text, path, label) => h('p.swap', {}, text, ' ', h('a', { href: path, 'data-link': true }, label));

export function loginPage(app, { query }) {
  const next = nextPath(query);
  const fields = {
    login: field({ name: 'login', label: 'Email hoặc tên đăng nhập', autocomplete: 'username', autocapitalize: 'none', spellcheck: 'false', maxlength: 254 }),
    password: field({ name: 'password', label: 'Mật khẩu', type: 'password', autocomplete: 'current-password', maxlength: 128 }),
  };
  const remember = checkbox('remember', 'Ghi nhớ đăng nhập trong 30 ngày');
  const el = sheetPage(app, { title: 'Đăng nhập', className: 'auth' }, form({
    fields,
    checks: { login: () => (fields.login.value.trim() ? '' : 'Nhập email hoặc tên đăng nhập.'), password: () => (fields.password.value ? '' : 'Nhập mật khẩu.') },
    label: 'Đăng nhập',
    before: h('div.split', {}, remember.el, h('a', { href: '/forgot-password', 'data-link': true }, 'Quên mật khẩu?')),
    async send() {
      const user = await app.api.login({ login: fields.login.value.trim(), password: fields.password.value, remember: remember.value });
      await app.signedIn(user, `Chào mừng trở lại, ${user.displayName}!`, next);
    },
    extra: swap('Chưa có tài khoản?', `/register?next=${encodeURIComponent(next)}`, 'Tạo tài khoản'),
  }));
  return { el, title: 'Đăng nhập' };
}

export function registerPage(app, { query }) {
  const next = nextPath(query);
  const terms = checkbox('acceptTerms', 'Tôi đồng ý với ', h('a', { href: '/terms', target: '_blank' }, 'điều khoản sử dụng'));
  const fields = {
    username: field({ name: 'username', label: 'Tên đăng nhập', autocomplete: 'username', autocapitalize: 'none', spellcheck: 'false', maxlength: 24 }),
    email: field({ name: 'email', label: 'Email', type: 'email', autocomplete: 'email', maxlength: 254, hint: 'Dùng để lấy lại mật khẩu, không hiển thị cho người chơi khác.' }),
    password: field({ name: 'password', label: 'Mật khẩu', type: 'password', autocomplete: 'new-password', maxlength: 128 }),
    confirm: field({ name: 'confirm', label: 'Nhập lại mật khẩu', type: 'password', autocomplete: 'new-password', maxlength: 128 }),
    acceptTerms: terms,
  };
  const words = ['', 'Yếu', 'Tạm được', 'Khá', 'Mạnh'];
  const strength = h('div.strength', { data: { level: '0' } }, h('i'), h('small'));
  fields.password.el.append(strength);
  fields.password.input.addEventListener('input', () => {
    const level = passwordStrength(fields.password.value);
    strength.dataset.level = String(level);
    strength.lastChild.textContent = words[level];
  });
  const el = sheetPage(app, { title: 'Tạo tài khoản', className: 'auth' }, form({
    fields,
    checks: {
      username: () => rules.username(fields.username.value),
      email: () => rules.email(fields.email.value),
      password: () => rules.password(fields.password.value),
      confirm: () => (fields.confirm.value === fields.password.value ? '' : 'Hai mật khẩu chưa giống nhau.'),
      acceptTerms: () => (terms.value ? '' : 'Bạn cần đồng ý điều khoản để tạo tài khoản.'),
    },
    label: 'Tạo tài khoản',
    async send() {
      const user = await app.api.register({
        username: fields.username.value.trim(), email: fields.email.value.trim(), password: fields.password.value,
        displayName: fields.username.value.trim(), acceptTerms: true, guestPlayerToken: app.game.online.playerToken,
      });
      await app.signedIn(user, `Tài khoản đã sẵn sàng, tặng bạn ${user.wallet.gold} vàng và ${user.wallet.gem} ngọc.`, next);
    },
    extra: swap('Đã có tài khoản?', '/login', 'Đăng nhập'),
  }));
  return { el, title: 'Tạo tài khoản' };
}

export function forgotPage(app) {
  const fields = { email: field({ name: 'email', label: 'Email đã đăng ký', type: 'email', autocomplete: 'email', maxlength: 254 }) };
  const body = form({
    fields,
    checks: { email: () => rules.email(fields.email.value) },
    label: 'Gửi liên kết đặt lại',
    async send() {
      const { message } = await app.api.forgotPassword(fields.email.value.trim());
      body.replaceWith(h('div.state', { role: 'status' }, icon('check', 'big'), h('h3', {}, 'Kiểm tra hộp thư'), h('p', {}, message), h('p', {}, 'Liên kết có hiệu lực trong 30 phút. Nhớ xem cả mục thư rác.'), h('a.btn', { href: '/login', 'data-link': true }, 'Về trang đăng nhập')));
    },
    extra: swap('Nhớ ra rồi?', '/login', 'Đăng nhập'),
  });
  return { el: sheetPage(app, { title: 'Quên mật khẩu', back: '/login', className: 'auth' }, body), title: 'Quên mật khẩu' };
}

export function resetPage(app) {
  // The token travels in the fragment, which browsers never send to servers; it is wiped from the address bar at once.
  const token = new URLSearchParams(window.location.hash.slice(1)).get('token') || '';
  window.history.replaceState(null, '', '/reset-password');
  if (!token) {
    return { title: 'Đặt lại mật khẩu', el: sheetPage(app, { title: 'Đặt lại mật khẩu', back: '/login', className: 'auth' }, h('div.state', { role: 'alert' }, icon('warning', 'big'), h('h3', {}, 'Liên kết không đầy đủ'), h('p', {}, 'Hãy mở lại liên kết trong email, hoặc yêu cầu liên kết mới.'), h('a.btn', { href: '/forgot-password', 'data-link': true }, 'Gửi liên kết mới'))) };
  }
  const fields = {
    password: field({ name: 'password', label: 'Mật khẩu mới', type: 'password', autocomplete: 'new-password', maxlength: 128 }),
    confirm: field({ name: 'confirm', label: 'Nhập lại mật khẩu', type: 'password', autocomplete: 'new-password', maxlength: 128 }),
  };
  const el = sheetPage(app, { title: 'Đặt lại mật khẩu', back: '/login', className: 'auth' }, form({
    fields,
    checks: { password: () => rules.password(fields.password.value), confirm: () => (fields.confirm.value === fields.password.value ? '' : 'Hai mật khẩu chưa giống nhau.') },
    label: 'Lưu mật khẩu mới',
    async send() {
      await app.api.resetPassword(token, fields.password.value);
      app.toast('Đã đổi mật khẩu. Mời bạn đăng nhập lại.');
      app.go('/login', { replace: true });
    },
  }));
  return { el, title: 'Đặt lại mật khẩu' };
}

export { field, form };
