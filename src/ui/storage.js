export function readStorage(key, fallback = null) {
  try {
    const val = localStorage.getItem(key);
    return val === null ? fallback : val;
  } catch {
    return fallback;
  }
}

export function writeStorage(key, value) {
  try {
    localStorage.setItem(key, String(value));
  } catch {
    // Ignore storage restrictions (private browsing / sandboxed iframes)
  }
}

export function loadTimePrefs() {
  let timeLimitSec = 600;
  let timeIncSec = 0;
  const savedMin = readStorage('steppe_chess_time_min');
  const savedInc = readStorage('steppe_chess_time_inc');
  if (savedMin !== null && Number.isFinite(Number(savedMin))) {
    timeLimitSec = Math.max(0, Math.min(180, Math.floor(Number(savedMin)))) * 60;
  }
  if (savedInc !== null && Number.isFinite(Number(savedInc))) {
    timeIncSec = Math.max(0, Math.min(60, Math.floor(Number(savedInc))));
  }
  return { timeLimitSec, timeIncSec };
}

export function loadPalettePref() {
  const saved = readStorage('steppe_chess_palette');
  return saved === 'colorblind' || saved === 'mono' || saved === 'classic' ? saved : 'colorblind';
}

export function loadQualityPref(presets) {
  const saved = readStorage('steppe_chess_quality');
  return saved && presets[saved] ? saved : 'balanced';
}
