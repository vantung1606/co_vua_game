import { Chess } from 'chess.js';

export const PIECE_LABELS = {
  p: { name: 'Bộ Binh', short: 'Tốt', symbolW: '♙', symbolB: '♟' },
  r: { name: 'Chiến Binh', short: 'Xe', symbolW: '♖', symbolB: '♜' },
  n: { name: 'Kỵ Sĩ', short: 'Mã', symbolW: '♘', symbolB: '♞' },
  b: { name: 'Pháp Sư', short: 'Tịnh', symbolW: '♗', symbolB: '♝' },
  q: { name: 'Sát Thủ', short: 'Hậu', symbolW: '♕', symbolB: '♛' },
  k: { name: 'Quốc Vương', short: 'Vua', symbolW: '♔', symbolB: '♚' },
};

export const PIECE_VALUES = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };

export const FILES = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];
export const RANKS = ['1', '2', '3', '4', '5', '6', '7', '8'];

export function squareToCoords(sq) {
  const file = sq.charCodeAt(0) - 97; // 0..7 (a..h)
  const rank = parseInt(sq[1], 10) - 1; // 0..7 (1..8)
  return { file, rank };
}

export function coordsToSquare(file, rank) {
  if (file < 0 || file > 7 || rank < 0 || rank > 7) return null;
  return `${FILES[file]}${rank + 1}`;
}

export class ChessRules {
  constructor() {
    this.chess = new Chess();
  }

  reset() {
    this.chess.reset();
  }

  getFen() {
    return this.chess.fen();
  }

  getTurn() {
    return this.chess.turn(); // 'w' or 'b'
  }

  getBoard() {
    return this.chess.board(); // 8x8 from rank 8 down to rank 1
  }

  getPieceAt(square) {
    return this.chess.get(square) || null;
  }

  getLegalMovesFrom(square) {
    return this.chess.moves({ square, verbose: true });
  }

  getAllLegalMoves() {
    return this.chess.moves({ verbose: true });
  }

  isPromotionMove(from, to) {
    const moves = this.chess.moves({ square: from, verbose: true });
    return moves.some((m) => m.to === to && Boolean(m.promotion));
  }

  makeMove(from, to, promotion = 'q') {
    try {
      return this.chess.move({ from, to, promotion });
    } catch {
      return null;
    }
  }

  undo() {
    return this.chess.undo();
  }

  getHistory() {
    return this.chess.history({ verbose: true });
  }

  isCheck() {
    return this.chess.isCheck();
  }

  isCheckmate() {
    return this.chess.isCheckmate();
  }

  isStalemate() {
    return this.chess.isStalemate();
  }

  isDraw() {
    return this.chess.isDraw();
  }

  isThreefoldRepetition() {
    return this.chess.isThreefoldRepetition();
  }

  isInsufficientMaterial() {
    return this.chess.isInsufficientMaterial();
  }

  isGameOver() {
    return this.chess.isGameOver();
  }

  getKingSquare(color) {
    const board = this.chess.board();
    for (let r = 0; r < 8; r++) {
      for (let f = 0; f < 8; f++) {
        const piece = board[r][f];
        if (piece && piece.type === 'k' && piece.color === color) {
          return piece.square;
        }
      }
    }
    return null;
  }

  getGameStatusText() {
    if (this.chess.isCheckmate()) {
      const winner = this.chess.turn() === 'w' ? 'Quân Đoàn Xương (Đen)' : 'Liên Minh Anh Hùng (Trắng)';
      return { ended: true, code: 'CHECKMATE', title: 'CHIẾU HẾT!', subtitle: `${winner} toàn thắng!` };
    }
    if (this.chess.isStalemate()) {
      return { ended: true, code: 'STALEMATE', title: 'HÒA CỜ (BẾ TẮC)', subtitle: 'Không còn nước đi hợp lệ.' };
    }
    if (this.chess.isInsufficientMaterial()) {
      return { ended: true, code: 'DRAW', title: 'HÒA CỜ', subtitle: 'Không đủ lực lượng để chiếu hết.' };
    }
    if (this.chess.isThreefoldRepetition()) {
      return { ended: true, code: 'DRAW', title: 'HÒA CỜ', subtitle: 'Thế cờ lặp lại 3 lần.' };
    }
    if (this.chess.isDraw()) {
      return { ended: true, code: 'DRAW', title: 'HÒA CỜ', subtitle: 'Luật 50 nước đi không ăn quân / tiến tốt.' };
    }
    const turnName = this.chess.turn() === 'w' ? 'Anh Hùng (Trắng)' : 'Quân Xương (Đen)';
    if (this.chess.isCheck()) {
      return { ended: false, code: 'CHECK', title: `CHIẾU TƯỚNG!`, subtitle: `Lượt ${turnName} bảo vệ Quốc Vương` };
    }
    return { ended: false, code: 'PLAYING', title: `Lượt ${turnName}`, subtitle: '' };
  }

  getCapturedPieces() {
    const history = this.chess.history({ verbose: true });
    const capturedByWhite = [];
    const capturedByBlack = [];
    for (const m of history) {
      if (m.captured) {
        if (m.color === 'w') capturedByWhite.push(m.captured);
        else capturedByBlack.push(m.captured);
      }
    }
    const order = { q: 1, r: 2, b: 3, n: 4, p: 5 };
    capturedByWhite.sort((a, b) => order[a] - order[b]);
    capturedByBlack.sort((a, b) => order[a] - order[b]);
    return { capturedByWhite, capturedByBlack };
  }
}

