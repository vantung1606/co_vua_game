export class OnlineClient {
  constructor(handlers = {}) {
    this.handlers = handlers;
    this.ws = null;
    this.playerId = this.getOrCreatePlayerId();
    this.name = this.getSavedName();
    this.roomCode = null;
    this.myColor = null;
    this.connected = false;
  }

  getOrCreatePlayerId() {
    try {
      let id = localStorage.getItem('steppe_chess_player_id');
      if (!id || id.length < 6) {
        id = `p_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 9)}`;
        localStorage.setItem('steppe_chess_player_id', id);
      }
      return id;
    } catch {
      return `p_${Math.random().toString(36).slice(2, 11)}`;
    }
  }

  getSavedName() {
    try {
      return localStorage.getItem('steppe_chess_player_name') || '';
    } catch {
      return '';
    }
  }

  setName(name) {
    this.name = String(name || '').trim().slice(0, 28) || 'Kỳ thủ';
    try {
      localStorage.setItem('steppe_chess_player_name', this.name);
    } catch {
      // Ignore storage errors
    }
  }

  getWsUrl() {
    const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    return `${proto}//${window.location.host}/ws`;
  }

  connect() {
    if (this.ws && (this.ws.readyState === WebSocket.OPEN || this.ws.readyState === WebSocket.CONNECTING)) {
      return Promise.resolve();
    }
    return new Promise((resolve, reject) => {
      const ws = new WebSocket(this.getWsUrl());
      this.ws = ws;
      let settled = false;
      ws.onopen = () => {
        this.connected = true;
        settled = true;
        this.handlers.onConnection?.(true);
        resolve();
      };
      ws.onerror = () => {
        if (!settled) {
          settled = true;
          reject(new Error('Không kết nối được máy chủ Online.'));
        }
      };
      ws.onclose = () => {
        this.connected = false;
        this.handlers.onConnection?.(false);
      };
      ws.onmessage = (ev) => {
        let msg;
        try {
          msg = JSON.parse(ev.data);
        } catch {
          return;
        }
        if (msg.type === 'room_joined') {
          this.roomCode = msg.room.code;
          this.myColor = msg.color;
          this.handlers.onRoomJoined?.(msg);
        } else if (msg.type === 'room_state') {
          this.handlers.onRoomState?.(msg.room);
        } else if (msg.type === 'move_applied') {
          this.handlers.onMoveApplied?.(msg);
        } else if (msg.type === 'matchmaking_waiting') {
          this.handlers.onMatchmakingWaiting?.(msg);
        } else if (msg.type === 'matchmaking_cancelled') {
          this.handlers.onMatchmakingCancelled?.();
        } else if (msg.type === 'error') {
          this.handlers.onError?.(msg.message);
        }
      };
    });
  }

  async send(payload) {
    await this.connect();
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify({ ...payload, playerId: this.playerId, name: this.name || 'Kỳ thủ' }));
    }
  }

  createRoom({ timeLimitSec, timeIncSec, visibility = 'private' }) {
    return this.send({ type: 'create_room', timeLimitSec, timeIncSec, visibility });
  }

  joinRoom(code) {
    return this.send({ type: 'join_room', code: String(code || '').trim().toUpperCase() });
  }

  findRandom({ timeLimitSec, timeIncSec }) {
    return this.send({ type: 'find_random', timeLimitSec, timeIncSec });
  }

  cancelRandom() {
    return this.send({ type: 'cancel_random' });
  }

  makeMove(from, to, promotion = 'q') {
    return this.send({ type: 'make_move', from, to, promotion });
  }

  resign() {
    return this.send({ type: 'resign' });
  }

  rematch() {
    return this.send({ type: 'rematch' });
  }

  leaveRoom() {
    this.roomCode = null;
    this.myColor = null;
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify({ type: 'leave_room', playerId: this.playerId }));
    }
  }

  async listPublicRooms() {
    const r = await fetch('/api/rooms');
    if (!r.ok) throw new Error('Không tải được danh sách phòng');
    return r.json();
  }

  async listRecentMatches() {
    const r = await fetch('/api/matches?limit=15');
    if (!r.ok) throw new Error('Không tải được lịch sử đấu');
    return r.json();
  }

  async getLeaderboard() {
    const r = await fetch('/api/leaderboard?limit=15');
    if (!r.ok) throw new Error('Không tải được bảng xếp hạng');
    return r.json();
  }
}

