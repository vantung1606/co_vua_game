import { h, fill } from '../dom.js';
import { button, iconButton } from './ui.js';

/**
 * The one 3D viewer used for every kind of product. It borrows the game's
 * canvas, so there is never a second WebGL context, and gives it back on close.
 */
export function createPreview(app) {
  const { game } = app;
  const poster = h('img.poster', { alt: '', width: 640, height: 480 });
  const canvasHost = h('div.preview-canvas');
  const overlay = h('div.preview-overlay');
  const tools = h('div.preview-tools', {});
  const el = h('div.preview', {}, poster, canvasHost, overlay, tools);
  let item = null;
  let live = false;

  const resize = () => {
    if (!live) return;
    const { clientWidth: w, clientHeight: hgt } = el;
    if (w && hgt) game.showroom.resize(w, hgt);
  };
  const observer = new ResizeObserver(resize);
  observer.observe(el);

  const showPoster = (next) => {
    item = next;
    poster.src = next.thumbnailUrl;
    poster.alt = `Hình ${next.name}`;
    el.classList.remove('live');
    fill(overlay, button('Xem 3D', { icon: 'cube', variant: 'on-image', onclick: () => void open() }));
    fill(tools);
  };

  const showTools = () => fill(tools,
    item.slot === 'character' && iconButton('motion', 'Phát hoạt cảnh', () => game.showroom.playIntro()),
    iconButton('minus', 'Thu nhỏ', () => game.showroom.zoom(1.18)),
    iconButton('plus', 'Phóng to', () => game.showroom.zoom(0.84)),
    iconButton('reset', 'Về góc ban đầu', () => game.showroom.reset(item.slot)),
    iconButton('expand', 'Mở rộng hoặc thu gọn khung xem', () => {
      el.classList.toggle('expanded');
      resize();
    }));

  const progress = (ratio) => {
    const bar = overlay.querySelector('.bar > i');
    if (bar) bar.style.transform = `scaleX(${Math.max(0.04, ratio)})`;
  };

  /** Loads the 3D view of the item whose poster is showing. */
  async function open() {
    const target = item;
    fill(overlay, h('div.preview-loading', { role: 'status' }, h('span', {}, 'Đang dựng mô hình...'), h('div.bar', {}, h('i'))));
    fill(tools);
    if (!live) {
      live = true;
      game.enterShowroom(canvasHost);
      resize();
    }
    // One frame for the progress bar to appear before the scene is built.
    await new Promise((done) => { requestAnimationFrame(() => setTimeout(done, 0)); });
    try {
      const parts = (target.metadata.items || []).map((id) => app.store.state.items?.find((i) => i.id === id)).filter(Boolean);
      if (!live || item !== target || !await game.showroom.open(target, { parts, onProgress: progress })) return;
      el.classList.add('live');
      fill(overlay, h('span.preview-hint', {}, 'Kéo để xoay, cuộn hoặc chụm để phóng'));
      showTools();
    } catch (err) {
      if (item !== target) return;
      console.warn('[Preview]', err);
      release();
      fill(overlay, h('div.preview-error', { role: 'alert' }, h('p', {}, 'Không dựng được mô hình 3D. Ảnh sản phẩm vẫn ở đây.'), button('Thử lại', { icon: 'reset', onclick: () => void open() })));
    }
  }

  function release() {
    if (!live) return;
    live = false;
    el.classList.remove('live', 'expanded');
    game.leaveShowroom();
  }

  const onKey = (e) => {
    if (e.key !== 'Escape' || !el.classList.contains('expanded')) return;
    e.stopImmediatePropagation();
    el.classList.remove('expanded');
    resize();
  };
  window.addEventListener('keydown', onKey, true);

  return {
    el,
    /** Shows an item; while 3D is already open the new item loads in 3D too. */
    show(next, { in3d = false } = {}) {
      const keepLive = live || in3d;
      if (item?.id === next.id && live) return;
      showPoster(next);
      if (keepLive) void open();
    },
    get live() { return live; },
    destroy() {
      release();
      observer.disconnect();
      window.removeEventListener('keydown', onKey, true);
    },
  };
}
