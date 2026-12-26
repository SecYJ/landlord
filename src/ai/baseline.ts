/**
 * 基礎貪心 Bot（壓測對照組）。
 * 首出：從最小的牌開始，能組多長就出多長；跟牌：永遠用最小的牌壓敵人，不壓隊友。
 * 沒有拆牌規劃、記牌、配合或搜索。
 */
import { countRanks, pickCards, type Card } from '../core/cards.ts';
import { toBeat, type PlayerView } from '../core/game.ts';
import { allMoves, type Move } from './moves.ts';

const isBomb = (m: Move): boolean => m.type === 'bomb' || m.type === 'rocket';

export function baselinePlay(view: PlayerView): Card[] {
  const hand = countRanks(view.hand);
  const prev = toBeat(view, view.seat);
  const moves = allMoves(hand, prev);
  if (!prev) {
    const low = hand.findIndex((n) => n > 0);
    const pool = moves.filter((m) => m.ranks.includes(low) && !isBomb(m));
    const list = pool.length ? pool : moves;
    list.sort((a, b) => b.size - a.size || a.rank - b.rank || sum(a) - sum(b));
    return pickCards(view.hand, list[0]!.ranks);
  }
  const finish = moves.find((m) => m.size === view.hand.length);
  if (finish) return pickCards(view.hand, finish.ranks);
  const mate = view.seat !== view.landlord && view.last!.seat !== view.landlord;
  if (mate || moves.length === 0) return [];
  moves.sort((a, b) => Number(isBomb(a)) - Number(isBomb(b)) || a.rank - b.rank || sum(a) - sum(b));
  return pickCards(view.hand, moves[0]!.ranks);
}

const sum = (m: Move): number => m.ranks.reduce((a, b) => a + b, 0);

/** 貪心叫牌：大牌點數夠就叫。 */
export function baselineBid(view: PlayerView): boolean {
  const c = countRanks(view.hand);
  return c[14]! * 4 + c[13]! * 3 + c[12]! * 2 + c[11]! >= 7;
}
