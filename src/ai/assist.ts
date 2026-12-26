/** 拖曳滑選的智能選牌：從滑過的牌裡挑出最合理的牌型。 */
import { countRanks, pickCards, type Card } from '../core/cards.ts';
import { identify, validatePlay, type Pattern } from '../core/patterns.ts';
import { allMoves, type Move } from './moves.ts';

const bomb = (m: Pattern): boolean => m.type === 'bomb' || m.type === 'rocket';

/**
 * - 跟牌：滑過的範圍裡若有能壓過上家的組合，選最小的那組（優先不動用炸彈）。
 * - 首出：整段就是合法牌型就全選；否則挑出涵蓋最多張的順子/連對/飛機等（至少五張且過半）。
 * - 都不成立時原樣全選，讓玩家自己調整。
 */
export function smartPick(dragged: readonly Card[], prev: Pattern | null): { cards: Card[]; pattern: Pattern | null } {
  if (dragged.length <= 1) return { cards: [...dragged], pattern: identify(dragged) };
  const whole = validatePlay(dragged, prev);
  if (whole) return { cards: [...dragged], pattern: whole };

  const moves = allMoves(countRanks(dragged), prev);
  let best: Move | null = null;
  if (prev) {
    for (const m of moves) {
      if (!best || Number(bomb(m)) - Number(bomb(best)) < 0
        || (bomb(m) === bomb(best) && (m.rank < best.rank || (m.rank === best.rank && sum(m) < sum(best))))) best = m;
    }
  } else {
    for (const m of moves) {
      if (m.size < 5 || m.size * 2 < dragged.length) continue;
      if (!best || m.size > best.size || (m.size === best.size && score(m) > score(best))) best = m;
    }
  }
  return best ? { cards: pickCards(dragged, best.ranks), pattern: best } : { cards: [...dragged], pattern: null };
}

const sum = (m: Move): number => m.ranks.reduce((a, b) => a + b, 0);
/** 同樣張數時偏好純粹的連續牌型，其次是點數小的 */
const score = (m: Move): number =>
  (m.type === 'straight' || m.type === 'pairs' || m.type === 'plane' ? 100 : 0) - sum(m) / m.size;
