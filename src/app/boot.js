import { fill } from './dom.js';
import { button } from './parts/ui.js';

/** Share of the progress bar each step takes; models are by far the largest download. */
const STEPS = { server: 0.08, session: 0.08, models: 0.84 };

/** Startup screen: server, session, then the equipped models. Shop items are not loaded here. */
export async function boot(app, done) {
  const screen = document.getElementById('boot');
  const line = document.getElementById('boot-status');
  const bar = document.getElementById('boot-bar');
  const extra = document.getElementById('boot-actions');
  let reached = 0;
  const progress = (label, value) => {
    line.textContent = label;
    reached = Math.max(reached, value);
    bar.style.transform = `scaleX(${reached})`;
    bar.parentElement.setAttribute('aria-valuenow', String(Math.round(reached * 100)));
  };
  const ask = (message, options) => new Promise((resolve) => {
    line.textContent = message;
    screen.classList.add('problem');
    fill(extra, options.map(([label, value, variant]) => button(label, { variant, onclick: () => {
      screen.classList.remove('problem');
      fill(extra);
      resolve(value);
    } })));
  });

  async function reachServer() {
    for (;;) {
      progress('Đang kết nối máy chủ...', 0.03);
      try {
        await app.api.health();
        return true;
      } catch {
        const retry = await ask('Không kết nối được máy chủ. Bạn vẫn có thể chơi với máy hoặc hai người trên thiết bị này.', [['Thử lại', true, 'primary'], ['Chơi ngoại tuyến', false, '']]);
        if (!retry) return false;
      }
    }
  }

  const online = await reachServer();
  app.store.setReachable(online);
  if (online) {
    progress('Đang kiểm tra phiên đăng nhập...', STEPS.server);
    try {
      const user = await app.api.me();
      app.store.setUser(user);
      app.game.setPlayerName(user.displayName);
    } catch (err) {
      // 401 simply means nobody is signed in.
      if (err.status !== 401) app.toast('Chưa khôi phục được phiên đăng nhập, bạn đang chơi với tư cách khách.');
    }
  }
  const from = STEPS.server + STEPS.session;
  progress('Đang tải quân cờ và bàn cờ...', from);
  const missing = await app.game.wear(app.store.state.equipped, (ratio) => progress('Đang tải quân cờ và bàn cờ...', from + ratio * STEPS.models));
  if (missing?.length) app.toast('Một số mô hình chưa tải được nên đang dùng quân cờ đơn giản. Tải lại trang để thử lại.');
  progress('Đang dựng thảo nguyên...', 1);
  await app.game.reveal();
  progress('Sẵn sàng', 1);
  done();
  screen.classList.add('done');
  setTimeout(() => screen.remove(), 700);
}

