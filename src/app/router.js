/** Small history router: `/shop/:category` patterns, one active page at a time. */
export function createRouter(routes, onChange) {
  const table = routes.map((r) => ({
    ...r,
    pattern: new RegExp(`^${r.path.replace(/:([a-z]+)/g, '(?<$1>[a-z0-9_-]+)')}/?$`),
  }));
  const resolve = () => {
    for (const route of table) {
      const hit = route.pattern.exec(window.location.pathname);
      if (hit) return { route, params: { ...hit.groups }, query: new URLSearchParams(window.location.search) };
    }
    return null;
  };
  const render = () => {
    const match = resolve();
    if (!match) {
      window.history.replaceState(null, '', '/');
      render();
      return;
    }
    onChange(match);
  };
  const go = (path, { replace = false } = {}) => {
    if (path !== window.location.pathname + window.location.search) {
      window.history[replace ? 'replaceState' : 'pushState'](null, '', path);
    }
    render();
  };
  window.addEventListener('popstate', render);
  // Plain links work as links (new tab, copy address) and as in-app navigation.
  document.addEventListener('click', (e) => {
    const a = e.target.closest?.('a[data-link]');
    if (!a || e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    e.preventDefault();
    go(a.getAttribute('href'));
  });
  return { go, start: render };
}
