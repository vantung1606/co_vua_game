// One family of line icons on a 24px grid, drawn for this game.
const PATHS = {
  play: '<path d="M8 21h8M9.2 21l1-9h3.6l1 9M12 12a3.6 3.6 0 1 0 0-7.2A3.6 3.6 0 0 0 12 12Z"/>',
  online: '<circle cx="12" cy="12" r="8.6"/><path d="M3.6 12h16.8M12 3.4c2.6 2.5 3.8 5.4 3.8 8.6s-1.2 6.1-3.8 8.6c-2.6-2.5-3.8-5.4-3.8-8.6S9.4 5.9 12 3.4Z"/>',
  local: '<circle cx="8" cy="8.2" r="3.2"/><circle cx="16.5" cy="9.2" r="2.5"/><path d="M2.8 19.5c.4-3.3 2.3-5.2 5.2-5.2s4.8 1.9 5.2 5.2M15.6 14.6c2.9-.3 4.9 1.4 5.5 4.4"/>',
  shop: '<path d="M4 9.5 5.5 4h13L20 9.5M5 10.5V20h14v-9.5"/><path d="M4 9.5a2.67 2.67 0 0 0 5.33 0 2.67 2.67 0 0 0 5.34 0 2.67 2.67 0 0 0 5.33 0M10 20v-5h4v5"/>',
  inventory: '<path d="M4 10h16v9.5H4zM4 10c0-3.5 2-5.5 4.5-5.5h7C18 4.5 20 6.5 20 10M4 13.5h5.5M14.5 13.5H20"/><path d="M9.5 12h5v4h-5z"/>',
  collection: '<path d="M4 4.5h7v7H4zM13 4.5h7v7h-7zM4 13.5h7v7H4z"/><path d="m16.5 13.2 1.1 2.3 2.5.3-1.8 1.7.5 2.5-2.3-1.2-2.3 1.2.5-2.5-1.8-1.7 2.5-.3z"/>',
  profile: '<circle cx="12" cy="8.5" r="4"/><path d="M4.5 20.5c.6-4.2 3.3-6.5 7.5-6.5s6.9 2.3 7.5 6.5"/>',
  settings: '<circle cx="12" cy="12" r="3"/><path d="M12 3v3M12 18v3M3 12h3M18 12h3M5.6 5.6l2.2 2.2M16.2 16.2l2.2 2.2M18.4 5.6l-2.2 2.2M7.8 16.2l-2.2 2.2"/>',
  back: '<path d="M14.5 5 7.5 12l7 7"/>',
  next: '<path d="m9.5 5 7 7-7 7"/>',
  close: '<path d="m6 6 12 12M18 6 6 18"/>',
  search: '<circle cx="10.5" cy="10.5" r="6"/><path d="m15 15 5 5"/>',
  character: '<path d="M6 11V8.5C6 5 8.5 3 12 3s6 2 6 5.5V11l-2 1v3l-4 2.5L8 15v-3z"/><path d="M8 10.5h8M12 10.5V14M7 21c.5-2 2-3 5-3s4.5 1 5 3"/>',
  chess_set: '<path d="M7 21h10M8 21c0-3 1.5-4 1.5-7M16 21c0-3-1.5-4-1.5-7M8.5 14h7M9 14l-1.5-6 2.5 1.5L12 5.5l2 4L16.5 8 15 14"/><circle cx="12" cy="4" r="1"/>',
  board: '<path d="M4 4h16v16H4z"/><path d="M12 4v16M4 12h16M4 8h16M4 16h16M8 4v16M16 4v16" opacity=".55"/>',
  arena: '<path d="M4 20V8h3V5h3v3h4V5h3v3h3v12zM10 20v-4.5a2 2 0 0 1 4 0V20"/>',
  environment: '<path d="m3 19 6-10 4 6.5 2-3L21 19z"/><circle cx="16.5" cy="6.5" r="2"/>',
  bundle: '<path d="M4 9h16v11H4zM3 6.5h18V9H3zM12 6.5V20M12 6.5C9 6.5 7.5 5.5 7.5 4.2 7.5 3 9 2.6 10 3.3c1 .7 2 3.2 2 3.2s1-2.5 2-3.2c1-.7 2.5-.3 2.5.9 0 1.3-1.5 2.3-4.5 2.3Z"/>',
  featured: '<path d="m12 3.5 2.5 5.6 6 .7-4.5 4.1 1.2 6-5.2-3-5.2 3 1.2-6L3.5 9.8l6-.7z"/>',
  history: '<path d="M4 12a8 8 0 1 0 2.5-5.8L4 8.5M4 4v4.5h4.5M12 7.5V12l3 2"/>',
  gold: '<circle cx="12" cy="12" r="8.2"/><path d="M8.5 15.5h7M9 15.5 8 10l2.5 1.5L12 8.5l1.5 3L16 10l-1 5.5"/>',
  gem: '<path d="M7 4.5h10l4 5.5-9 10L3 10zM3 10h18M9 10l3 10 3-10-3-5.5z"/>',
  gift: '<path d="M5 11h14v9H5zM4 7.5h16V11H4zM12 7.5V20M12 7.5S11 3.5 8.7 3.5a2 2 0 0 0 0 4zM12 7.5s1-4 3.3-4a2 2 0 0 1 0 4z"/>',
  eye: '<path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12Z"/><circle cx="12" cy="12" r="3"/>',
  eyeOff: '<path d="M4 4l16 16M9.5 6A9.8 9.8 0 0 1 12 5.5c6 0 9.5 6.5 9.5 6.5a16 16 0 0 1-2.8 3.5M6.2 7.8A15.6 15.6 0 0 0 2.5 12S6 18.5 12 18.5c1.5 0 2.8-.4 4-1M10 10a3 3 0 0 0 4 4"/>',
  cube: '<path d="m12 3 8 4.5v9L12 21l-8-4.5v-9zM4 7.5l8 4.5 8-4.5M12 12v9"/>',
  check: '<path d="m5 12.5 4.5 4.5L19 7"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  minus: '<path d="M5 12h14"/>',
  reset: '<path d="M20 12a8 8 0 1 1-2.5-5.8L20 8.5M20 4v4.5h-4.5"/>',
  expand: '<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/>',
  motion: '<path d="M7 5v14l11-7z"/>',
  warning: '<path d="M12 4 2.8 19.5h18.4zM12 10v4.5M12 17v.3"/>',
  logout: '<path d="M10 4H5v16h5M14 8l4 4-4 4M18 12H9"/>',
  hint: '<path d="M9 17h6M10 20h4M12 3.5a6 6 0 0 0-3.5 10.9c.5.4.5 1.1.5 2.6h6c0-1.5 0-2.2.5-2.6A6 6 0 0 0 12 3.5Z"/>',
  undo: '<path d="M8 5 4 9l4 4M4 9h10a5.5 5.5 0 0 1 0 11H9"/>',
  camera: '<path d="M4 7h11v10H4zM15 11l5-3v8l-5-3z"/>',
  flip: '<path d="M5 9a7.5 7.5 0 0 1 13-2l2 2M20 4.5V9h-4.5M19 15a7.5 7.5 0 0 1-13 2l-2-2M4 19.5V15h4.5"/>',
  flag: '<path d="M6 21V4M6 4.5c4-2 7 2 12 0V13c-5 2-8-2-12 0"/>',
  menu: '<path d="M4 7h16M4 12h16M4 17h16"/>',
  home: '<path d="m3.5 11.5 8.5-7.5 8.5 7.5M6 10v10h12V10M10 20v-5h4v5"/>',
  list: '<path d="M8 6h12M8 12h12M8 18h12M4 6h.3M4 12h.3M4 18h.3"/>',
  link: '<path d="M9.5 14.5 15 9M8 11l-2.5 2.5a3.9 3.9 0 0 0 5.5 5.5L13 17M16 13l2.5-2.5A3.9 3.9 0 0 0 13 5L11 7"/>',
  crown: '<path d="M4 18h16M5 15 3.5 7l5 3.5L12 5l3.5 5.5 5-3.5L19 15z"/>',
  lock: '<path d="M6 11h12v9H6zM8.5 11V8a3.5 3.5 0 0 1 7 0v3"/>',
  dice: '<path d="M5 5h14v14H5z"/><path d="M9 9h.1M15 15h.1M12 12h.1M15 9h.1M9 15h.1" stroke-width="2.4"/>',
};

/** @param {keyof typeof PATHS} name @param {string} [className] @returns {SVGSVGElement} */
export function icon(name, className = '') {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('class', `icon ${className}`.trim());
  svg.innerHTML = PATHS[name] || ''; // constant markup from the table above
  return svg;
}

/** Fills `<i data-icon="name">` placeholders of the static page. */
export function hydrateIcons(root = document) {
  root.querySelectorAll('i[data-icon]').forEach((el) => el.replaceWith(icon(el.dataset.icon)));
}
