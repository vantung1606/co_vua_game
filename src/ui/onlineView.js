import { END_REASON_LABELS, escapeHtml, formatTimeLimitLabel } from '../core/formatters.js';

export function renderPublicRoomsHtml(rooms) {
  if (!Array.isArray(rooms) || rooms.length === 0) {
    return '<div class="setting-hint">Chưa có phòng công khai nào đang chờ. Hãy bấm Tạo Phòng ở tab Chơi ngay!</div>';
  }
  return rooms
    .map(
      (r) => `
      <div class="online-row">
        <div>
          <strong>${escapeHtml(r.white_name || 'Kỳ thủ')} · ${escapeHtml(r.code)}</strong>
          <small>⏱ ${escapeHtml(formatTimeLimitLabel(r.time_limit_sec, r.time_inc_sec))} · Đang chờ đối thủ</small>
        </div>
        <button class="mini-pill" data-join-room="${escapeHtml(r.code)}">Vào</button>
      </div>`
    )
    .join('');
}

export function renderMatchHistoryHtml(matches) {
  if (!Array.isArray(matches) || matches.length === 0) {
    return '<div class="setting-hint">Chưa có trận đấu online nào được lưu.</div>';
  }
  return matches
    .map((m) => {
      const result = m.winner_color === 'w' ? 'Trắng thắng' : m.winner_color === 'b' ? 'Đen thắng' : 'Hòa';
      const reason = END_REASON_LABELS[m.end_reason] || m.end_reason || 'Kết thúc';
      return `
      <div class="online-row">
        <div>
          <strong>${escapeHtml(m.white_name)} vs ${escapeHtml(m.black_name)}</strong>
          <small>${escapeHtml(result)} (${escapeHtml(reason)}) · ${Number(m.total_moves) || 0} ply · Phòng ${escapeHtml(m.room_code)}</small>
        </div>
        <span class="mini-pill">${escapeHtml(m.time_control || '∞')}</span>
      </div>`;
    })
    .join('');
}

export function renderLeaderboardHtml(players) {
  if (!Array.isArray(players) || players.length === 0) {
    return '<div class="setting-hint">Chưa có kỳ thủ nào hoàn tất ván đấu.</div>';
  }
  return players
    .map((p, idx) => {
      const wins = Number(p.wins) || 0;
      const draws = Number(p.draws) || 0;
      const losses = Number(p.losses) || 0;
      const pts = wins * 3 + draws;
      return `
      <div class="online-row">
        <div>
          <strong>#${idx + 1} ${escapeHtml(p.display_name || 'Kỳ thủ')}</strong>
          <small>Thắng ${wins} · Hòa ${draws} · Thua ${losses}</small>
        </div>
        <span class="mini-pill">${pts} điểm</span>
      </div>`;
    })
    .join('');
}
