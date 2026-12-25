import { computeBestMove } from './ai.js';

self.onmessage = (ev) => {
  const { id, fen, level } = ev.data || {};
  try {
    const move = computeBestMove(fen, level);
    self.postMessage({ id, move });
  } catch (err) {
    self.postMessage({ id, error: err?.message || 'AI error', move: null });
  }
};
