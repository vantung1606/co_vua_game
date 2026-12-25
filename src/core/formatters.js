export const QUALITY_ORDER = ['smooth', 'balanced', 'high'];

export const QUALITY_PRESETS = {
  smooth: { label: 'Mượt', maxDpr: 1.0, minDpr: 0.85, shadows: false, shadowSize: 512, soft: false, throttle: true },
  balanced: { label: 'Cân bằng', maxDpr: 1.5, minDpr: 1.0, shadows: true, shadowSize: 1024, soft: false, throttle: true },
  high: { label: 'Cao', maxDpr: 2.0, minDpr: 1.35, shadows: true, shadowSize: 2048, soft: true, throttle: false },
};

export const END_REASON_LABELS = {
  CHECKMATE: 'Chiếu hết',
  RESIGN: 'Đầu hàng',
  TIMEOUT: 'Hết giờ',
  STALEMATE: 'Bế tắc',
  DRAW: 'Hòa cờ',
};

export function formatClock(sec, timeLimitSec) {
  if (timeLimitSec <= 0) return '∞';
  const s = Math.max(0, Math.ceil(sec));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${m}:${String(r).padStart(2, '0')}`;
}

export function formatTimeLimitLabel(sec, inc = 0) {
  if (!sec || sec <= 0) return '∞';
  return `${Math.round(sec / 60)}p${inc > 0 ? `+${inc}` : ''}`;
}

export function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}
