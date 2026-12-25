import { h, fill } from '../dom.js';
import { icon } from '../icons.js';
import { CATALOG_BY_ID } from '../../game/wardrobe.js';
import { sheetPage } from '../parts/shell.js';
import { button, errorState, formatNumber, money, whileBusy } from '../parts/ui.js';
import { field, form, rules } from './auth.js';

const DATE = new Intl.DateTimeFormat('vi-VN', { dateStyle: 'long' });
const SLOTS = [['character', 'Nhân vật'], ['chess_set', 'Bộ quân'], ['board', 'Bàn cờ'], ['arena', 'Sân đấu'], ['environment', 'Cảnh quan']];

const stat = (label, value) => h('div', {}, h('dt', {}, label), h('dd', {}, value));

function editForm(app, user, done) {
  const fields = {
    displayName: field({ name: 'displayName', label: 'Tên hiển thị', value: user.displayName, maxlength: 28 }),
    email: field({ name: 'email', label: 'Email', type: 'email', value: user.email || '', maxlength: 254 }),
    currentPassword: field({ name: 'currentPassword', label: 'Mật khẩu hiện tại (chỉ cần khi đổi email)', type: 'password', autocomplete: 'current-password', maxlength: 128 }),
  };
  const emailChanged = () => fields.email.value.trim().toLowerCase() !== (user.email || '');
  return form({
    fields,
    checks: {
      displayName: () => (fields.displayName.value.trim().length >= 2 ? '' : 'Tên hiển thị cần ít nhất 2 ký tự.'),
      email: () => (emailChanged() ? rules.email(fields.email.value) : ''),
      currentPassword: () => (emailChanged() && !fields.currentPassword.value ? 'Nhập mật khẩu để xác nhận đổi email.' : ''),
    },
    label: 'Lưu thay đổi',
    async send() {
      const next = await app.api.updateProfile({
        displayName: fields.displayName.value.trim(),
        ...(emailChanged() && { email: fields.email.value.trim(), currentPassword: fields.currentPassword.value }),
      });
      app.store.setUser(next);
      app.game.setPlayerName(next.displayName);
      app.toast('Đã lưu hồ sơ.');
      done();
    },
    extra: button('Hủy', { variant: 'wide', onclick: done }),
  });
}

export function profilePage(app) {
  const body = h('div.profile');
  const equippedList = (equipped) => h('ul.equipped', {}, SLOTS.map(([slot, label]) => {
    const row = CATALOG_BY_ID.get(equipped[slot]);
    return h('li', {}, h('a', { href: `/inventory/${slot}`, 'data-link': true }, h('img', { src: row.thumbnail_url, alt: '', width: 640, height: 480, loading: 'lazy' }), h('span', {}, h('small', {}, label), h('b', {}, row.name))));
  }));

  function guest() {
    fill(body,
      h('div.state', {}, icon('profile', 'big'), h('h3', {}, 'Bạn đang là khách'), h('p', {}, 'Tạo tài khoản để lưu thành tích, nhận vàng sau mỗi ván trực tuyến và mua vật phẩm.'),
        h('div.actions', {}, h('a.btn.primary', { href: '/register', 'data-link': true }, 'Tạo tài khoản'), h('a.btn', { href: '/login', 'data-link': true }, 'Đăng nhập'))),
      equippedList(app.store.state.equipped));
  }

  function show() {
    const { user, equipped } = app.store.state;
    if (!user) {
      guest();
      return;
    }
    const p = user.progress;
    const logout = button('Đăng xuất', { icon: 'logout', onclick: () => void whileBusy(logout, () => app.signOut()) });
    fill(body,
      h('div.identity', {}, h('img', { src: CATALOG_BY_ID.get(equipped.character).thumbnail_url, alt: 'Nhân vật đại diện', width: 640, height: 480 }),
        h('div', {}, h('h2', {}, user.displayName), h('p.muted', {}, `@${user.username}`), h('p', {}, h('span.rank', {}, icon('crown'), p.rank), ` Cấp ${p.level}`))),
      h('div.xp', {}, h('div.meter', { role: 'img', 'aria-label': `${p.levelXp} trên ${p.nextLevelXp} điểm kinh nghiệm` }, h('i', { style: { transform: `scaleX(${p.nextLevelXp ? p.levelXp / p.nextLevelXp : 0})` } })),
        h('small', {}, `${formatNumber(p.levelXp)} / ${formatNumber(p.nextLevelXp)} XP tới cấp ${p.level + 1}`, p.nextRank && ` · ${formatNumber(p.nextRank.at - p.rankPoints)} điểm nữa lên ${p.nextRank.name}`)),
      h('dl.stats', {}, stat('Số ván', formatNumber(p.totalMatches)), stat('Thắng', formatNumber(user.wins)), stat('Thua', formatNumber(user.losses)), stat('Hòa', formatNumber(user.draws)), stat('Tỉ lệ thắng', `${p.winRate}%`),
        stat('Tham gia', user.createdAt ? DATE.format(new Date(user.createdAt)) : 'Không rõ')),
      h('div.balance', {}, money('gold', user.wallet.gold), money('gem', user.wallet.gem), h('a', { href: '/shop/transactions', 'data-link': true }, 'Lịch sử giao dịch')),
      !user.email && h('p.banner', {}, 'Tài khoản chưa có email nên không thể lấy lại mật khẩu. Hãy thêm email bên dưới.'),
      h('h3', {}, 'Đang trang bị'), equippedList(equipped),
      h('div.actions', {}, button('Sửa hồ sơ', { onclick: () => fill(body, editForm(app, user, show)) }), logout));
  }

  show();
  if (app.store.state.user) {
    app.store.refreshUser().then(show).catch((err) => {
      if (err.status === 401) void app.sessionLost();
      else body.prepend(errorState(err, null));
    });
  }
  return { el: sheetPage(app, { title: 'Hồ sơ', back: app.homePath() }, body), title: 'Hồ sơ' };
}

const TERMS = [
  ['Tài khoản', 'Bạn chịu trách nhiệm giữ kín mật khẩu của mình. Mỗi email chỉ đăng ký được một tài khoản. Tên hiển thị không được xúc phạm hay mạo danh người khác.'],
  ['Vàng, ngọc và vật phẩm', 'Vàng và ngọc chỉ kiếm được trong trò chơi, không mua bằng tiền thật và không đổi ra tiền. Vật phẩm chỉ thay đổi hình ảnh, không ảnh hưởng luật cờ hay sức mạnh quân cờ.'],
  ['Chơi công bằng', 'Không dùng phần mềm phân tích trong ván trực tuyến, không cố ý bỏ trận để thao túng kết quả.'],
  ['Dữ liệu được lưu', 'Tên đăng nhập, email, mật khẩu đã băm, kết quả ván đấu trực tuyến, giao dịch và vật phẩm. Email chỉ dùng để lấy lại mật khẩu.'],
  ['Lưu trữ trên thiết bị', 'Trò chơi dùng một cookie đăng nhập và bộ nhớ trình duyệt để giữ cài đặt của bạn. Không có cookie quảng cáo.'],
];

export function termsPage(app) {
  return { title: 'Điều khoản sử dụng', el: sheetPage(app, { title: 'Điều khoản sử dụng' }, h('div.terms', {}, TERMS.map(([title, text]) => h('section', {}, h('h3', {}, title), h('p', {}, text))))) };
}
