/** 輕量模擬器：三家明牌的點數計數狀態，用來跑蒙地卡羅與殘局搜索。 */
import type { Pattern } from '../core/patterns.ts';
import { minus, total, type Counts, type Move } from './moves.ts';
import { policyMove } from './policy.ts';

export interface World {
  hands: [Counts, Counts, Counts];
  left: [number, number, number];
  landlord: number;
  turn: number;
  prev: Pattern | null;
  prevSeat: number;
  passes: number;
}

export interface Outcome {
  landlordWon: boolean;
  /** 模擬途中新增的炸彈/王炸數 */
  bombs: number;
}

export function makeWorld(
  hands: [Counts, Counts, Counts], landlord: number, turn: number, prev: Pattern | null, prevSeat: number, passes: number,
): World {
  return {
    hands, left: [total(hands[0]), total(hands[1]), total(hands[2])], landlord, turn, prev, prevSeat, passes,
  };
}

export function cloneWorld(w: World): World {
  return {
    hands: [w.hands[0], w.hands[1], w.hands[2]],
    left: [w.left[0], w.left[1], w.left[2]],
    landlord: w.landlord, turn: w.turn, prev: w.prev, prevSeat: w.prevSeat, passes: w.passes,
  };
}

/** 就地推進一手（手牌陣列採 copy-on-write，clone 之間可安全共用）。 */
export function step(w: World, move: Move | null): void {
  const s = w.turn;
  if (move) {
    w.hands[s] = minus(w.hands[s]!, move.ranks);
    w.left[s]! -= move.size;
    w.prev = move;
    w.prevSeat = s;
    w.passes = 0;
  } else if (++w.passes === 2) {
    w.prev = null;
    w.passes = 0;
  }
  w.turn = (s + 1) % 3;
}

const MAX_STEPS = 400;

/** 三家都用基礎策略打到底。 */
export function rollout(w: World): Outcome {
  let bombs = 0;
  for (let i = 0; i < MAX_STEPS; i++) {
    const last = (w.turn + 2) % 3;
    if (w.left[last] === 0) return { landlordWon: last === w.landlord, bombs };
    const s = w.turn;
    const m = policyMove({
      seat: s, landlord: w.landlord, left: w.left, hand: w.hands[s]!, prev: w.prev, prevSeat: w.prevSeat, teamwork: true,
    });
    if (m && (m.type === 'bomb' || m.type === 'rocket')) bombs++;
    step(w, m);
  }
  throw new Error('模擬超過步數上限');
}
