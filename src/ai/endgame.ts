/**
 * 殘局搜索。
 *
 * 1. `findSureWin`：不完全資訊下的「必勝路線」—— 不論另外兩家牌怎麼分，
 *    每一步都打外面壓不過的牌，直到剩最後一手。找到就等於穩贏。
 * 2. `solve`：對某個具體牌況（完全資訊）做帶置換表的 Alpha-Beta 勝負搜索。
 */
import { decompose } from './decompose.ts';
import { allMoves, keyOf, minus, total, type Counts, type Move } from './moves.ts';
import type { Pattern } from '../core/patterns.ts';
import { cloneWorld, step, type World } from './sim.ts';
import { unbeatable } from './policy.ts';

// ───────────────────────── 必勝路線 ─────────────────────────

export function findSureWin(
  hand: Counts, prev: Pattern | null, unseen: Counts, maxOpponentLeft: number, nodeLimit = 4000,
): Move | null {
  const memo = new Map<number, Move | null>();
  let nodes = 0;

  /** 擁有牌權時，hand 是否必勝；回傳第一步。 */
  const lead = (c: Counts): Move | null => {
    const key = keyOf(c);
    const hit = memo.get(key);
    if (hit !== undefined) return hit;
    if (++nodes > nodeLimit) return null;
    memo.set(key, null);
    const d = decompose(c);
    if (d.turns === 1) {
      memo.set(key, d.groups[0]!);
      return d.groups[0]!;
    }
    const moves = allMoves(c, null);
    const size = total(c);
    for (const m of moves) {
      if (m.size === size) {
        memo.set(key, m);
        return m;
      }
    }
    const safe = moves.filter((m) => unbeatable(m, unseen, maxOpponentLeft));
    // 先試大手的、最後才動炸彈
    safe.sort((a, b) => b.size - a.size);
    for (const m of safe) {
      if (lead(minus(c, m.ranks))) {
        memo.set(key, m);
        return m;
      }
    }
    return null;
  };

  if (!prev) return lead(hand);
  const size = total(hand);
  const replies = allMoves(hand, prev);
  for (const m of replies) if (m.size === size) return m;
  for (const m of replies) {
    if (unbeatable(m, unseen, maxOpponentLeft) && lead(minus(hand, m.ranks))) return m;
  }
  return null;
}

// ───────────────────────── 完全資訊求解 ─────────────────────────

export class NodeBudget {
  left: number;
  constructor(n: number) {
    this.left = n;
  }
}

/**
 * 地主在此牌況下雙方最佳打法是否獲勝。超出節點預算回傳 null。
 * 勝負只有兩值，Alpha-Beta 退化為「找到一步致勝就剪枝」。
 */
export function solve(w: World, budget: NodeBudget, table: Map<string, boolean>): boolean | null {
  const last = (w.turn + 2) % 3;
  if (w.left[last] === 0) return last === w.landlord;
  if (--budget.left < 0) return null;

  const s = w.turn;
  const hand = w.hands[s]!;
  const p = w.prev;
  const key = `${keyOf(w.hands[0])},${keyOf(w.hands[1])},${keyOf(w.hands[2])},${s}${
    p ? `,${w.prevSeat}${p.type}${p.rank}.${p.len}` : ''}`;
  const hit = table.get(key);
  if (hit !== undefined) return hit;

  const isLandlord = s === w.landlord;
  const moves = allMoves(hand, p);
  const size = w.left[s]!;
  for (const m of moves) {
    if (m.size === size) {
      table.set(key, isLandlord);
      return isLandlord;
    }
  }
  orderMoves(moves, p !== null);
  const options: (Move | null)[] = moves;
  if (p) {
    // 隊友領牌時先試「不要」，其餘情況最後才試
    const mateHolds = !isLandlord && w.prevSeat !== w.landlord;
    if (mateHolds) options.unshift(null);
    else options.push(null);
  }

  let unknown = false;
  for (const m of options) {
    const child = cloneWorld(w);
    step(child, m);
    const r = solve(child, budget, table);
    if (r === null) {
      unknown = true;
      if (budget.left < 0) return null;
      continue;
    }
    if (r === isLandlord) {
      table.set(key, r);
      return r;
    }
  }
  if (unknown) return null;
  table.set(key, !isLandlord);
  return !isLandlord;
}

function orderMoves(moves: Move[], following: boolean): void {
  const weight = (m: Move): number => {
    const bomb = m.type === 'bomb' || m.type === 'rocket' ? 50 : 0;
    return following ? m.rank + bomb : m.rank * 0.8 - m.size * 2 + bomb;
  };
  moves.sort((a, b) => weight(a) - weight(b));
}
