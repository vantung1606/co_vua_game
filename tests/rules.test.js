import test from 'node:test';
import assert from 'node:assert/strict';
import { ChessRules, coordsToSquare, squareToCoords } from '../src/chess/rules.js';

function playSequence(rules, moves) {
  for (const [from, to, promo] of moves) {
    const res = rules.makeMove(from, to, promo);
    assert.ok(res, `Expected legal move ${from}->${to}${promo ? '=' + promo : ''}`);
  }
}

test('coordinate conversion round-trips accurately', () => {
  assert.deepEqual(squareToCoords('a1'), { file: 0, rank: 0 });
  assert.deepEqual(squareToCoords('h8'), { file: 7, rank: 7 });
  assert.equal(coordsToSquare(0, 0), 'a1');
  assert.equal(coordsToSquare(7, 7), 'h8');
  assert.equal(coordsToSquare(-1, 0), null);
  assert.equal(coordsToSquare(0, 8), null);
});

test('pawn cannot capture horizontally and illegal moves return null', () => {
  const rules = new ChessRules();
  playSequence(rules, [
    ['e2', 'e4'],
    ['d7', 'd5'],
    ['d2', 'd4'],
    ['e7', 'e5'],
  ]);
  assert.equal(rules.makeMove('e4', 'd4'), null);
  assert.equal(rules.makeMove('e4', 'e5'), null);
  const cap = rules.makeMove('e4', 'd5');
  assert.ok(cap && cap.captured === 'p');
});

test('en passant capture works correctly', () => {
  const rules = new ChessRules();
  playSequence(rules, [
    ['e2', 'e4'],
    ['a7', 'a6'],
    ['e4', 'e5'],
    ['d7', 'd5'],
  ]);
  const ep = rules.makeMove('e5', 'd6');
  assert.ok(ep);
  assert.ok(ep.flags.includes('e'));
  assert.equal(rules.getPieceAt('d5'), null);
  assert.equal(rules.getPieceAt('d6')?.type, 'p');
});

test('castling kingside and queenside succeed when legal', () => {
  const rules = new ChessRules();
  playSequence(rules, [
    ['e2', 'e4'], ['d7', 'd5'],
    ['g1', 'f3'], ['b8', 'c6'],
    ['f1', 'e2'], ['c8', 'f5'],
    ['d2', 'd3'], ['d8', 'd6'],
    ['e1', 'g1'], // White O-O
    ['e8', 'c8'], // Black O-O-O
  ]);
  assert.equal(rules.getPieceAt('g1')?.type, 'k');
  assert.equal(rules.getPieceAt('f1')?.type, 'r');
  assert.equal(rules.getPieceAt('c8')?.type, 'k');
  assert.equal(rules.getPieceAt('d8')?.type, 'r');
});

test('castling through check is rejected', () => {
  const rules = new ChessRules();
  rules.chess.load('r3k2r/8/8/8/8/8/4r3/R3K2R w KQkq - 0 1');
  assert.equal(rules.makeMove('e1', 'g1'), null);
  rules.chess.load('r3k2r/8/8/8/8/5r2/8/R3K2R w KQkq - 0 1');
  assert.equal(rules.makeMove('e1', 'g1'), null);
});

test('pawn promotion detects promotion move and upgrades piece', () => {
  const rules = new ChessRules();
  rules.chess.load('4k3/P7/8/8/8/8/8/4K3 w - - 0 1');
  assert.equal(rules.isPromotionMove('a7', 'a8'), true);
  const m = rules.makeMove('a7', 'a8', 'n');
  assert.ok(m);
  assert.equal(m.promotion, 'n');
  assert.equal(rules.getPieceAt('a8')?.type, 'n');
});

test('check and checkmate (Fool’s Mate) are reported accurately', () => {
  const rules = new ChessRules();
  playSequence(rules, [
    ['f2', 'f3'],
    ['e7', 'e5'],
    ['g2', 'g4'],
    ['d8', 'h4'],
  ]);
  assert.equal(rules.isCheck(), true);
  assert.equal(rules.isCheckmate(), true);
  assert.equal(rules.isGameOver(), true);
  assert.equal(rules.getKingSquare('w'), 'e1');
  const status = rules.getGameStatusText();
  assert.equal(status.code, 'CHECKMATE');
  assert.equal(status.ended, true);
});

test('stalemate, insufficient material, threefold repetition, and 50-move draw', () => {
  const stalemate = new ChessRules();
  stalemate.chess.load('7k/5Q2/6K1/8/8/8/8/8 b - - 0 1');
  assert.equal(stalemate.isStalemate(), true);
  assert.equal(stalemate.getGameStatusText().code, 'STALEMATE');

  const insuff = new ChessRules();
  insuff.chess.load('8/8/8/4k3/8/8/4K3/8 w - - 0 1');
  assert.equal(insuff.isInsufficientMaterial(), true);
  assert.equal(insuff.getGameStatusText().code, 'DRAW');

  const rep = new ChessRules();
  playSequence(rep, [
    ['g1', 'f3'], ['g8', 'f6'], ['f3', 'g1'], ['f6', 'g8'],
    ['g1', 'f3'], ['g8', 'f6'], ['f3', 'g1'], ['f6', 'g8'],
  ]);
  assert.equal(rep.isThreefoldRepetition(), true);
  assert.equal(rep.isDraw(), true);

  const fifty = new ChessRules();
  fifty.chess.load('4k3/8/8/8/8/8/8/4K2R w - - 100 60');
  assert.equal(fifty.isDraw(), true);
});

test('undo and captured piece tracking work consistently', () => {
  const rules = new ChessRules();
  playSequence(rules, [
    ['e2', 'e4'],
    ['d7', 'd5'],
    ['e4', 'd5'],
    ['d8', 'd5'],
  ]);
  assert.deepEqual(rules.getCapturedPieces(), {
    capturedByWhite: ['p'],
    capturedByBlack: ['p'],
  });
  rules.undo();
  assert.deepEqual(rules.getCapturedPieces(), {
    capturedByWhite: ['p'],
    capturedByBlack: [],
  });
});

