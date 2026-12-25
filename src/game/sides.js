import { PIECE_LABELS } from '../chess/rules.js';
import { MEDIEVAL_KEY } from '../scene/cosmetics/sets/index.js';

const MEDIEVAL = { w: 'Anh Hùng', b: 'Quân Xương', whiteLong: 'Liên Minh Anh Hùng', blackLong: 'Quân Đoàn Xương' };

/** What to call each side: the medieval armies have names, every other set is simply White and Black. */
export function sideName(set, color) {
  if (set === MEDIEVAL_KEY) return MEDIEVAL[color];
  return color === 'w' ? 'Quân Trắng' : 'Quân Đen';
}

/** Rewrites the engine's status sentences for sets that are not the medieval armies. */
export function describeSides(set, text = '') {
  if (set === MEDIEVAL_KEY) return text;
  return text
    .replace('Liên Minh Anh Hùng (Trắng)', 'Quân Trắng')
    .replace('Quân Đoàn Xương (Đen)', 'Quân Đen')
    .replace('Anh Hùng (Trắng)', 'quân Trắng')
    .replace('Quân Xương (Đen)', 'quân Đen');
}

/** Character name for the medieval armies, the ordinary piece name for sculpted sets. */
export function pieceName(set, type) {
  return set === MEDIEVAL_KEY ? PIECE_LABELS[type].name : `Quân ${PIECE_LABELS[type].short}`;
}
