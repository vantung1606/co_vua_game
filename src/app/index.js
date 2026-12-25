import { readStorage } from '../ui/storage.js';
import { CATALOG_BY_ID } from '../game/wardrobe.js';
import { api } from './api.js';
import { boot } from './boot.js';
import { hydrateIcons } from './icons.js';
import { forgotPage, loginPage, registerPage, resetPage } from './pages/auth.js';
import { chessSetsPage, collectionPage, inventoryPage } from './pages/inventory.js';
import { menuPage, setupPage } from './pages/menu.js';
import { profilePage, termsPage } from './pages/profile.js';
import { shopPage, transactionsPage } from './pages/shop.js';
import { createRouter } from './router.js';
import { createStore } from './store.js';

const SITE = 'Cờ Vua Thảo Nguyên 3D';

/** `full` pages hide the scene completely, so it need not be drawn behind them. */
const ROUTES = [
  { path: '/', page: menuPage },
  { path: '/game', game: true },
  { path: '/play', page: setupPage('ai') },
  { path: '/local', page: setupPage('pvp') },
  { path: '/online', lobby: true },
  { path: '/settings', settings: true },
  { path: '/login', page: loginPage },
  { path: '/register', page: registerPage },
  { path: '/forgot-password', page: forgotPage },
  { path: '/reset-password', page: resetPage },
  { path: '/terms', page: termsPage },
  { path: '/profile', page: profilePage },
  { path: '/shop', page: shopPage, full: true },
  { path: '/shop/transactions', page: transactionsPage, full: true, account: true },
  { path: '/shop/:category', page: shopPage, full: true },
  { path: '/inventory', page: inventoryPage, full: true },
  { path: '/inventory/:category', page: inventoryPage, full: true },
  { path: '/collection', page: collectionPage, full: true },
  { path: '/collection/chess-sets', page: chessSetsPage, full: true },
];

/** @param {object} game the interface returned by main.js */
export function startApp(game) {
  const host = document.getElementById('pages');
  const hud = document.getElementById('hud');
  const store = createStore();
  let current = null; // mounted page: { el, destroy? }

  const unmount = () => {
    current?.destroy?.();
    current?.el.remove();
    current = null;
  };

  const app = {
    api, game, store,
    toast: (message) => game.showToast(message, 3200),
    go: (path, opts) => router.go(path, opts),
    homePath: () => (game.playing ? '/game' : '/'),
    wear: () => game.wear(store.state.equipped).then(applyBackdrop),
    fail(err) {
      game.sound.playUi('error');
      if (err.status === 401) {
        void app.sessionLost();
        return;
      }
      app.toast(err.message || 'Có lỗi xảy ra, vui lòng thử lại.');
    },
    async signedIn(user, message, next) {
      store.setUser(user);
      game.setPlayerName(user.displayName);
      game.online.renewSession();
      game.sound.playUi('reward');
      app.toast(message);
      router.go(next, { replace: true });
      await app.wear();
    },
    async signOut() {
      await api.logout();
      game.online.renewSession();
      store.setUser(null);
      app.toast('Đã đăng xuất.');
      router.go('/');
      await app.wear();
    },
    async sessionLost() {
      store.setUser(null);
      app.toast('Phiên đăng nhập đã hết hạn, mời bạn đăng nhập lại.');
      router.go(`/login?next=${encodeURIComponent(window.location.pathname)}`, { replace: true });
      await app.wear();
    },
    startMatch(choice) {
      game.start(choice);
    },
  };

  /** The title screen may show another landscape than the one equipped for matches. */
  function applyBackdrop() {
    if (!game.playing && window.location.pathname === '/') game.setMenuEnvironment(readStorage('steppe_chess_backdrop') || CATALOG_BY_ID.get(store.state.equipped.environment).metadata.key);
  }

  function show({ route, params, query }) {
    if (route.game && !game.playing) {
      router.go('/', { replace: true });
      return;
    }
    if (route.path === '/' && game.playing) {
      // Going back out of a local game ends it; an online match must be resigned, not left by accident.
      if (game.inRoom) router.go('/game', { replace: true });
      else game.toMenu();
      return;
    }
    if (route.account && !store.state.user) {
      router.go(`/login?next=${encodeURIComponent(window.location.pathname)}`, { replace: true });
      return;
    }
    unmount();
    game.closeLobby();
    game.closeSettings();
    hud.classList.toggle('hidden', !game.playing || Boolean(route.page));
    const page = route.page || ((route.lobby || route.settings) && !game.playing ? menuPage : null);
    if (page) {
      current = page(app, { params, query });
      host.append(current.el);
      if (route.page) current.el.querySelector('h1')?.setAttribute('tabindex', '-1');
    }
    document.title = current?.title ? `${current.title} · ${SITE}` : SITE;
    game.setPageOpen(Boolean(route.page) && game.playing, Boolean(route.full));
    if (route.lobby) game.openLobby();
    if (route.settings) game.openSettings();
    if (route.path !== '/') game.sound.playUi('open');
  }

  const router = createRouter(ROUTES, show);
  Object.assign(game.hooks, {
    started: () => {
      if (window.location.pathname !== '/game') router.go('/game', { replace: true });
      // A match is always played in the equipped landscape.
      void game.wear(store.state.equipped);
    },
    menu: () => router.go('/'),
    lobbyClosed: () => { if (window.location.pathname === '/online') router.go(app.homePath()); },
    settingsClosed: () => { if (window.location.pathname === '/settings') router.go(app.homePath()); },
  });

  for (const id of ['btn-shop', 'm-btn-shop']) document.getElementById(id)?.addEventListener('click', () => router.go('/shop'));
  document.addEventListener('click', (e) => e.target.closest?.('button, a[data-link], input[type=radio]') && game.sound.playUi('tap'));
  document.addEventListener('keydown', (e) => {
    // Dialogs and an enlarged preview handle Escape themselves.
    if (e.key !== 'Escape' || e.defaultPrevented || !current || document.querySelector('dialog[open], .modal:not(.hidden)')) return;
    if (window.location.pathname !== '/') router.go(app.homePath());
  });
  hydrateIcons();
  void boot(app, () => {
    const invite = (new URLSearchParams(window.location.search).get('room') || '').trim();
    router.start();
    if (/^[a-zA-Z0-9]{4,8}$/.test(invite)) {
      router.go('/online');
      game.inviteTo(invite.toUpperCase());
    }
  });
  return app;
}
