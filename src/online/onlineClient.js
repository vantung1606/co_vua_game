export class OnlineClient {
  constructor(handlers = {}) {
    this.handlers = handlers;
    this.ws = null;
    this.playerToken = this.getOrCreatePlayerToken();
    this.name = this.getSavedName();
    this.roomCode = null;
    this.myColor = null;
    this.connected = false;
    this.manualDisconnect = false;
    this.reconnectAttempts = 0;
    this.reconnectTimer = null;
    this.maxReconnectAttempts = 6;
  }

  generateSecretToken() {
    const bytes = new Uint8Array(32);
    if (globalThis.crypto?.getRandomValues) {
      globalThis.crypto.getRandomValues(bytes);
    } else {
      throw new Error('Trình duyệt không hỗ trợ Web Crypto API.');
    }
    let bin = '';
    for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
    return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  }

  getOrCreatePlayerToken() {
    try {
      let token = localStorage.getItem('steppe_chess_player_token');
      if (!token || !/^[A-Za-z0-9_-]{24,128}$/.test(token)) {
        token = this.generateSecretToken();
        localStorage.setItem('steppe_chess_player_token', token);
      }
      return token;
    } catch {
      return this.generateSecretToken();
    }
  }

  persistPlayerToken(token) {
    if (typeof token !== 'string' || !/^[A-Za-z0-9_-]{24,128}$/.test(token)) return;
    this.playerToken = token;
    try {
      localStorage.setItem('steppe_chess_player_token', token);
    } catch {
      // Ignore storage errors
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
        this.manualDisconnect = false;
        const wasReconnect = this.reconnectAttempts > 0;
        this.reconnectAttempts = 0;
        if (this.reconnectTimer) {
          clearTimeout(this.reconnectTimer);
          this.reconnectTimer = null;
        }
        settled = true;
        this.handlers.onConnection?.(true, { reconnected: wasReconnect });
        if (wasReconnect && this.roomCode) {
          ws.send(JSON.stringify({
            type: 'join_room',
            code: this.roomCode,
            playerToken: this.playerToken,
            name: this.name || 'Kỳ thủ',
          }));
        }
        resolve();
      };
      ws.onerror = () => {
        if (!settled) {
          settled = true;
          reject(new Error('Không kết nối được máy chủ Online.'));
        }
      };
      ws.onclose = (ev) => {
        this.connected = false;
        if (ev?.code === 4001) {
          this.manualDisconnect = true;
          this.handlers.onConnection?.(false, { replaced: true });
          return;
        }
        this.handlers.onConnection?.(false, { reconnecting: Boolean(!this.manualDisconnect && this.roomCode) });
        this.scheduleReconnect();
      };
      ws.onmessage = (ev) => {
        let msg;
        try {
          msg = JSON.parse(ev.data);
        } catch {
          return;
        }
        if (msg.type === 'session_token' && msg.playerToken) {
          this.persistPlayerToken(msg.playerToken);
        } else if (msg.type === 'room_joined') {
          if (msg.playerToken) this.persistPlayerToken(msg.playerToken);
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

  scheduleReconnect() {
    if (this.manualDisconnect || !this.roomCode || this.reconnectTimer) return;
    if (this.reconnectAttempts >= this.maxReconnectAttempts) return;
    const delayMs = Math.min(15000, 1000 * Math.pow(2, this.reconnectAttempts));
    this.reconnectAttempts += 1;
    this.reconnectTimer = setTimeout(() => {
      this.reconnectTimer = null;
      if (this.manualDisconnect || !this.roomCode) return;
      this.connect().catch(() => this.scheduleReconnect());
    }, delayMs);
  }

  async send(payload) {
    this.manualDisconnect = false;
    await this.connect();
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify({ ...payload, playerToken: this.playerToken, name: this.name || 'Kỳ thủ' }));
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

  makeMove(from, to, promotion = 'q', expectedPly = undefined) {
    const payload = { type: 'make_move', from, to, promotion };
    if (Number.isInteger(expectedPly)) payload.expectedPly = expectedPly;
    return this.send(payload);
  }

  resign() {
    return this.send({ type: 'resign' });
  }

  rematch() {
    return this.send({ type: 'rematch' });
  }

  leaveRoom() {
    this.manualDisconnect = true;
    this.reconnectAttempts = 0;
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    this.roomCode = null;
    this.myColor = null;
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify({ type: 'leave_room', playerToken: this.playerToken }));
    }
  }

  async fetchJson(url, opts = {}) {
    const r = await fetch(url, {
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json', ...(opts.headers || {}) },
      ...opts,
    });
    const data = await r.json().catch(() => ({}));
    if (!r.ok) {
      const err = new Error(data.message || data.error || 'Yêu cầu thất bại.');
      err.code = data.error;
      err.status = r.status;
      throw err;
    }
    return data;
  }

  getMe() {
    return this.fetchJson('/api/v1/users/me');
  }

  register({ username, password, displayName }) {
    return this.fetchJson('/api/v1/auth/register', {
      method: 'POST',
      body: JSON.stringify({ username, password, displayName, guestPlayerToken: this.playerToken }),
    });
  }

  login({ username, password }) {
    return this.fetchJson('/api/v1/auth/login', {
      method: 'POST',
      body: JSON.stringify({ username, password }),
    });
  }

  logout() {
    return this.fetchJson('/api/v1/auth/logout', { method: 'POST' });
  }

  getCatalog() {
    return this.fetchJson('/api/v1/catalog');
  }

  getWallet() {
    return this.fetchJson('/api/v1/wallet');
  }

  purchaseItem(itemId, idempotencyKey) {
    return this.fetchJson('/api/v1/shop/purchases', {
      method: 'POST',
      headers: { 'Idempotency-Key': idempotencyKey },
      body: JSON.stringify({ itemId, idempotencyKey }),
    });
  }

  getInventory() {
    return this.fetchJson('/api/v1/inventory');
  }

  equipItem(itemId) {
    return this.fetchJson('/api/v1/inventory/equip', {
      method: 'POST',
      body: JSON.stringify({ itemId }),
    });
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

