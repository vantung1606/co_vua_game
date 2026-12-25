import { Chess } from 'chess.js';

// Material values (centipawns)
const MATERIAL = {
  p: 100,
  n: 320,
  b: 330,
  r: 500,
  q: 900,
  k: 20000,
};

// Classic Piece-Square Tables (from White's perspective, index 0 = a8 ... 63 = h1)
const PST = {
  p: [
    0,  0,  0,  0,  0,  0,  0,  0,
   50, 50, 50, 50, 50, 50, 50, 50,
   10, 10, 20, 30, 30, 20, 10, 10,
    5,  5, 10, 25, 25, 10,  5,  5,
    0,  0,  0, 20, 20,  0,  0,  0,
    5, -5,-10,  0,  0,-10, -5,  5,
    5, 10, 10,-20,-20, 10, 10,  5,
    0,  0,  0,  0,  0,  0,  0,  0,
  ],
  n: [
  -50,-40,-30,-30,-30,-30,-40,-50,
  -40,-20,  0,  0,  0,  0,-20,-40,
  -30,  0, 10, 15, 15, 10,  0,-30,
  -30,  5, 15, 20, 20, 15,  5,-30,
  -30,  0, 15, 20, 20, 15,  0,-30,
  -30,  5, 10, 15, 15, 10,  5,-30,
  -40,-20,  0,  5,  5,  0,-20,-40,
  -50,-40,-30,-30,-30,-30,-40,-50,
  ],
  b: [
  -20,-10,-10,-10,-10,-10,-10,-20,
  -10,  0,  0,  0,  0,  0,  0,-10,
  -10,  0,  5, 10, 10,  5,  0,-10,
  -10,  5,  5, 10, 10,  5,  5,-10,
  -10,  0, 10, 10, 10, 10,  0,-10,
  -10, 10, 10, 10, 10, 10, 10,-10,
  -10,  5,  0,  0,  0,  0,  5,-10,
  -20,-10,-10,-10,-10,-10,-10,-20,
  ],
  r: [
    0,  0,  0,  0,  0,  0,  0,  0,
    5, 10, 10, 10, 10, 10, 10,  5,
   -5,  0,  0,  0,  0,  0,  0, -5,
   -5,  0,  0,  0,  0,  0,  0, -5,
   -5,  0,  0,  0,  0,  0,  0, -5,
   -5,  0,  0,  0,  0,  0,  0, -5,
   -5,  0,  0,  0,  0,  0,  0, -5,
    0,  0,  0,  5,  5,  0,  0,  0,
  ],
  q: [
  -20,-10,-10, -5, -5,-10,-10,-20,
  -10,  0,  0,  0,  0,  0,  0,-10,
  -10,  0,  5,  5,  5,  5,  0,-10,
   -5,  0,  5,  5,  5,  5,  0, -5,
    0,  0,  5,  5,  5,  5,  0, -5,
  -10,  5,  5,  5,  5,  5,  0,-10,
  -10,  0,  5,  0,  0,  0,  0,-10,
  -20,-10,-10, -5, -5,-10,-10,-20,
  ],
  k: [
  -30,-40,-40,-50,-50,-40,-40,-30,
  -30,-40,-40,-50,-50,-40,-40,-30,
  -30,-40,-40,-50,-50,-40,-40,-30,
  -30,-40,-40,-50,-50,-40,-40,-30,
  -20,-30,-30,-40,-40,-30,-30,-20,
  -10,-20,-20,-20,-20,-20,-20,-10,
   20, 20,  0,  0,  0,  0, 20, 20,
   20, 30, 10,  0,  0, 10, 30, 20,
  ],
};

function evaluateBoard(chess) {
  if (chess.isCheckmate()) {
    return chess.turn() === 'w' ? -99999 : 99999;
  }
  if (chess.isDraw() || chess.isStalemate()) {
    return 0;
  }

  let score = 0;
  const board = chess.board();
  for (let r = 0; r < 8; r++) {
    for (let f = 0; f < 8; f++) {
      const piece = board[r][f];
      if (!piece) continue;
      const idx = piece.color === 'w' ? r * 8 + f : (7 - r) * 8 + f;
      const val = MATERIAL[piece.type] + PST[piece.type][idx];
      score += piece.color === 'w' ? val : -val;
    }
  }
  return score;
}

function orderMoves(moves) {
  return moves.sort((a, b) => {
    const scoreA =
      (a.captured ? 10 * MATERIAL[a.captured] - MATERIAL[a.piece] : 0) +
      (a.promotion ? MATERIAL[a.promotion] : 0) +
      (a.san.includes('+') ? 40 : 0);
    const scoreB =
      (b.captured ? 10 * MATERIAL[b.captured] - MATERIAL[b.piece] : 0) +
      (b.promotion ? MATERIAL[b.promotion] : 0) +
      (b.san.includes('+') ? 40 : 0);
    return scoreB - scoreA;
  });
}

function minimax(chess, depth, alpha, beta, maximizing) {
  if (depth === 0 || chess.isGameOver()) {
    return evaluateBoard(chess);
  }

  const moves = orderMoves(chess.moves({ verbose: true }));
  if (maximizing) {
    let best = -Infinity;
    for (const move of moves) {
      chess.move(move);
      const val = minimax(chess, depth - 1, alpha, beta, false);
      chess.undo();
      if (val > best) best = val;
      if (val > alpha) alpha = val;
      if (beta <= alpha) break;
    }
    return best;
  } else {
    let best = Infinity;
    for (const move of moves) {
      chess.move(move);
      const val = minimax(chess, depth - 1, alpha, beta, true);
      chess.undo();
      if (val < best) best = val;
      if (val < beta) beta = val;
      if (beta <= alpha) break;
    }
    return best;
  }
}

/**
 * Compute best move for current position.
 * level: 'easy' (depth 1 + noise), 'medium' (depth 2), 'hard' (depth 3)
 */
export function computeBestMove(fen, level = 'medium') {
  const chess = new Chess(fen);
  const moves = orderMoves(chess.moves({ verbose: true }));
  if (moves.length === 0) return null;

  const isMax = chess.turn() === 'w';
  const depth = level === 'easy' ? 1 : level === 'hard' ? 3 : 2;
  const noise = level === 'easy' ? 140 : level === 'medium' ? 20 : 0;

  let bestMove = moves[0];
  let bestVal = isMax ? -Infinity : Infinity;

  for (const move of moves) {
    chess.move(move);
    const baseVal = minimax(chess, depth - 1, -Infinity, Infinity, !isMax);
    chess.undo();

    const jitter = noise > 0 ? (Math.random() - 0.5) * noise : 0;
    const val = baseVal + jitter;

    if (isMax ? val > bestVal : val < bestVal) {
      bestVal = val;
      bestMove = move;
    }
  }

  return bestMove;
}

let aiWorker = null;
let aiReqSeq = 1;
const aiPending = new Map();

function ensureAiWorker() {
  if (typeof Worker === 'undefined') return null;
  if (aiWorker) return aiWorker;
  try {
    aiWorker = new Worker(new URL('./ai.worker.js', import.meta.url), { type: 'module' });
    aiWorker.onmessage = (ev) => {
      const { id, move } = ev.data || {};
      const entry = aiPending.get(id);
      if (!entry) return;
      aiPending.delete(id);
      entry.resolve(move || null);
    };
    aiWorker.onerror = () => {
      for (const [, entry] of aiPending.entries()) entry.resolve(null);
      aiPending.clear();
      aiWorker.terminate();
      aiWorker = null;
    };
    return aiWorker;
  } catch {
    return null;
  }
}

/**
 * Run minimax off the main thread in a Web Worker when available, falling back
 * to synchronous computation in non-Worker environments (e.g. Node tests).
 */
export function computeBestMoveAsync(fen, level = 'medium') {
  const worker = ensureAiWorker();
  if (!worker) {
    return Promise.resolve(computeBestMove(fen, level));
  }
  const id = aiReqSeq++;
  return new Promise((resolve) => {
    aiPending.set(id, { resolve });
    worker.postMessage({ id, fen, level });
  });
}

