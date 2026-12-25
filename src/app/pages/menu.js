import { h, fill } from '../dom.js';
import { icon } from '../icons.js';
import { CATALOG_BY_ID, keysFor } from '../../game/wardrobe.js';
import { readStorage, writeStorage } from '../../ui/storage.js';
import { sheetPage, walletBar } from '../parts/shell.js';
import { button, iconButton } from '../parts/ui.js';

const BACKDROP_KEY = 'steppe_chess_backdrop';
const SCENES = [...CATALOG_BY_ID.values()].filter((i) => i.slot === 'environment' && i.is_active);

const primary = [
  ['/play', 'play', 'Chơi với máy', 'Ba cấp độ, có gợi ý nước đi'],
  ['/online', 'online', 'Đấu trực tuyến', 'Ghép ngẫu nhiên hoặc mời bạn bè'],
  ['/local', 'local', 'Hai người một máy', 'Bàn cờ tự xoay theo lượt'],
];
const secondary = [
  ['/shop', 'shop', 'Cửa hàng'], ['/inventory', 'inventory', 'Kho đồ'], ['/collection', 'collection', 'Bộ sưu tập'],
  ['/profile', 'profile', 'Hồ sơ'], ['/settings', 'settings', 'Cài đặt'],
];

/** Lets the title screen show any landscape. Matches still use the equipped one. */
function backdropPicker(app) {
  const equippedKey = () => keysFor(app.store.state.equipped).environment;
  let index = SCENES.findIndex((s) => s.metadata.key === (readStorage(BACKDROP_KEY) || equippedKey()));
  if (index < 0) index = 0;
  const label = h('span', { 'aria-live': 'polite' });
  const show = () => {
    label.textContent = SCENES[index].name;
    app.game.setMenuEnvironment(SCENES[index].metadata.key);
  };
  const turn = (step) => {
    index = (index + step + SCENES.length) % SCENES.length;
    writeStorage(BACKDROP_KEY, SCENES[index].metadata.key);
    show();
  };
  show();
  return h('div.backdrop-picker', { role: 'group', 'aria-label': 'Phông nền màn hình chính' },
    iconButton('back', 'Phông nền trước', () => turn(-1)), icon('environment'), label, iconButton('next', 'Phông nền sau', () => turn(1)));
}

function accountCard(app) {
  const el = h('div.account');
  const draw = () => {
    const { user, equipped } = app.store.state;
    fill(el, user && h('a.me', { href: '/profile', 'data-link': true },
      h('img', { src: CATALOG_BY_ID.get(equipped.character)?.thumbnail_url, alt: '', width: 640, height: 480 }),
      h('span', {}, h('b', {}, user.displayName), h('small', {}, `Cấp ${user.progress.level} · ${user.progress.rank}`))));
  };
  draw();
  return { el, destroy: app.store.subscribe(draw) };
}

export function menuPage(app) {
  const account = accountCard(app);
  const wallet = walletBar(app);
  const el = h('main.page.menu', {},
    h('header.menu-top', {}, account.el, wallet.el),
    h('div.menu-main', {},
      h('div.wordmark', {}, h('h1', {}, 'Cờ Vua', h('span', {}, 'Thảo Nguyên')), h('p', {}, 'Bàn cờ 3D, luật quốc tế')),
      h('nav.menu-nav', { 'aria-label': 'Chế độ chơi' }, primary.map(([href, name, label, note], i) => h('a.menu-item', { href, 'data-link': true, class: i === 0 && 'lead' }, icon(name), h('span', {}, h('b', {}, label), h('small', {}, note))))),
      h('nav.menu-nav.minor', { 'aria-label': 'Tài khoản và vật phẩm' }, secondary.map(([href, name, label]) => h('a.menu-item', { href, 'data-link': true }, icon(name), h('span', {}, label))))),
    backdropPicker(app));
  return { el, destroy: () => { account.destroy(); wallet.destroy(); } };
}

const LEVELS = [['easy', 'Dễ', 'Cho người mới tập'], ['medium', 'Trung bình', 'Biết bẫy cơ bản'], ['hard', 'Khó', 'Tính sâu, phạt sai lầm']];
const TIMES = [[0, 'Không giới hạn'], [180, '3 phút'], [300, '5 phút'], [600, '10 phút'], [900, '15 phút'], [1800, '30 phút']];

/** Radio buttons drawn as tiles. */
function choices(name, legend, options, current, onchange) {
  return h('fieldset.choices', {}, h('legend', {}, legend),
    options.map(([value, label, note]) => h('label', {},
      h('input', { type: 'radio', name, value: String(value), checked: value === current, onchange: () => onchange(value) }),
      h('span', {}, h('b', {}, label), note && h('small', {}, note)))));
}

export function setupPage(mode) {
  return (app) => {
    const { level, timeLimitSec } = app.game.options;
    const pick = { level };
    const vsAi = mode === 'ai';
    const title = vsAi ? 'Chơi với máy' : 'Hai người một máy';
    const el = sheetPage(app, { title },
      vsAi && choices('level', 'Cấp độ', LEVELS, level, (v) => { pick.level = v; }),
      choices('time', 'Thời gian mỗi bên', TIMES, timeLimitSec, (v) => app.game.setTime(v)),
      h('p.muted', {}, vsAi ? 'Bạn cầm quân Trắng và đi trước.' : 'Trắng đi trước. Có thể tắt tự xoay bàn trong Cài đặt.'),
      button('Vào trận', { variant: 'primary wide', icon: 'play', onclick: () => app.startMatch({ mode, level: pick.level }) }),
      h('a.btn.wide', { href: '/collection/chess-sets', 'data-link': true }, icon('chess_set'), h('span', {}, 'Đổi bộ quân cờ')));
    return { el, title };
  };
}
