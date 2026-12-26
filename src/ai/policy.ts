/**
 * 角色感知的基礎策略。
 *
 * 只看「自己的手牌 + 公開資訊（各家剩餘張數、桌面牌、外面未現身的牌）」。
 * 低階 Bot 直接用它；高階 Bot 用它當蒙地卡羅模擬裡三家的打法，以及候選走法的先驗。
 */
import { R10, RA, RJ, RK, R2, RANKS, RBJ, RQ, RRJ } from '../core/cards.ts';
import type { Pattern } from '../core/patterns.ts';
import { bestWings, decompose, evaluate, rankValue, TURN_COST } from './decompose.ts';
import {
  body, followCores, keyOf, makeMove, minus, total, wingSpec, type Core, type Counts, type Move,
} from './moves.ts';

export interface Situation {
  seat: number;
  landlord: number;
  /** 三家剩餘張數 */
  left: readonly number[];
  hand: Counts;
  /** 需要壓過的牌；null 代表自己有牌權 */
  prev: Pattern | null;
  prevSeat: number;
  /** 外面（另外兩家合計）尚未現身的牌；模擬時可省略以加速 */
  unseen?: Counts;
  /** 是否啟用農民配合細節（低階 Bot 關閉） */
  teamwork?: boolean;
}

export type Role = 'landlord' | 'gatekeeper' | 'runner';

/** gatekeeper = 地主上家（出完牌就輪到地主）；runner = 地主下家。 */
export function roleOf(seat: number, landlord: number): Role {
  if (seat === landlord) return 'landlord';
  return (seat + 1) % 3 === landlord ? 'gatekeeper' : 'runner';
}

export const isEnemy = (a: number, b: number, landlord: number): boolean =>
  a !== b && (a === landlord || b === landlord);

/** 主體 + 最划算帶牌 → 完整走法；帶不出來回傳 null。 */
export function completeCore(hand: Counts, core: Core): Move | null {
  const { count, unit } = wingSpec(core.type, core.len);
  if (unit === 0) return makeMove(core.type, core.rank, core.len);
  const rest = minus(hand, body(core.type, core.rank, core.len));
  const wings = bestWings(rest, count, unit, core.type === 'triple1' ? core.rank : -1);
  return wings ? makeMove(core.type, core.rank, core.len, wings) : null;
}

export function followMoves(hand: Counts, prev: Pattern): Move[] {
  const out: Move[] = [];
  for (const core of followCores(hand, prev)) {
    const m = completeCore(hand, core);
    if (m) out.push(m);
  }
  return out;
}

export const isBomb = (m: Pattern): boolean => m.type === 'bomb' || m.type === 'rocket';

function minEnemyLeft(s: Situation): number {
  if (s.seat !== s.landlord) return s.left[s.landlord]!;
  return Math.min(s.left[(s.seat + 1) % 3]!, s.left[(s.seat + 2) % 3]!);
}

const teammateOf = (s: Situation): number => 3 - s.seat - s.landlord;

/**
 * 外面有沒有任何一家可能壓過 m。只在 unseen 可用時精確；
 * maxLeft 是可能持牌者的最大張數，張數不夠的牌型直接排除。
 */
export function unbeatable(m: Pattern, unseen: Counts, maxLeft: number): boolean {
  if (m.type === 'rocket') return true;
  if (maxLeft >= 2 && unseen[RBJ] && unseen[RRJ]) return false;
  if (maxLeft >= 4) {
    for (let r = m.type === 'bomb' ? m.rank + 1 : 0; r <= R2; r++) if (unseen[r] === 4) return false;
  }
  if (m.type === 'bomb') return true;
  if (maxLeft < m.size) return true;
  const per = m.type === 'single' || m.type === 'straight' ? 1
    : m.type === 'pair' || m.type === 'pairs' ? 2
      : m.type === 'four1' || m.type === 'four2' ? 4 : 3;
  const chain = m.type === 'straight' || m.type === 'pairs' || m.type.startsWith('plane');
  const top = chain ? RA - m.len + 1 : per === 1 ? RRJ : R2;
  for (let r = m.rank + 1; r <= top; r++) {
    let ok = true;
    for (let k = 0; k < m.len && ok; k++) ok = unseen[r + k]! >= per;
    if (ok) return false;
  }
  return true;
}

/** 0..1：這手牌打出去後拿回牌權的粗估機率。 */
function controlOdds(m: Pattern, unseen: Counts | undefined, enemyMax: number): number {
  if (unseen && unbeatable(m, unseen, enemyMax)) return 1;
  if (isBomb(m)) return 0.9;
  if (m.type === 'single') return m.rank === RRJ ? 0.97 : m.rank === RBJ ? 0.8 : m.rank === R2 ? 0.55 : Math.max(0, (m.rank - 7) * 0.06);
  if (m.type === 'pair') return m.rank === R2 ? 0.92 : m.rank === RA ? 0.65 : Math.max(0, (m.rank - 5) * 0.08);
  if (m.type === 'straight' || m.type === 'pairs') return Math.min(0.95, 0.35 + (m.rank + m.len - 1) * 0.035 + (m.len - 5) * 0.05);
  if (m.type.startsWith('plane')) return 0.85;
  return Math.min(0.95, 0.3 + m.rank * 0.05);
}

// ───────────────────────── 首出 ─────────────────────────

export interface Scored { move: Move | null; score: number }

/** 首出評分：對拆牌方案中的每一組打分。 */
export function scoreLeads(s: Situation): Scored[] {
  const d = decompose(s.hand);
  const enemyLeft = minEnemyLeft(s);
  const groups = d.groups;
  const enemyMax = s.seat === s.landlord
    ? Math.max(s.left[(s.seat + 1) % 3]!, s.left[(s.seat + 2) % 3]!)
    : s.left[s.landlord]!;
  const farmer = s.seat !== s.landlord;
  const mate = farmer ? teammateOf(s) : -1;
  const mateLeft = farmer ? s.left[mate]! : 99;
  const out: Scored[] = [];

  for (const g of groups) {
    let v = 0;
    const odds = controlOdds(g, s.unseen, enemyMax);
    // 小牌先走；張數多的先走
    v -= rankValue(Math.min(R2, g.type === 'straight' || g.type === 'pairs' ? g.rank + 2 : g.rank)) * 1.0;
    v += Math.min(6, (g.size - 1) * 0.8);

    if (isBomb(g)) v -= 30;
    else if (g.rank >= R2 && g.type !== 'four1') v -= 6;

    // 剩兩手：先出能拿回牌權的那手，再走另一手
    if (groups.length === 2) v += odds * 40;
    else if (groups.length === 3) v += odds * 6;

    // 敵人張數比這手牌少，對方只剩炸彈能擋
    if (enemyMax < g.size) v += 8;

    if (g.type === 'single') {
      if (enemyLeft === 1) v += -60 + g.rank * 4; // 報單：不放單張，非放不可就放最大的
      else if (enemyLeft === 2) v -= 3;
    } else if (g.type === 'pair') {
      if (enemyLeft === 2) v += -50 + g.rank * 3;
    } else if (enemyLeft === g.size) v += -12 + odds * 12;

    if (farmer && s.teamwork !== false) {
      if (mateLeft === 1 && enemyLeft > 1 && g.type === 'single') v += 45 - g.rank * 4;
      if (mateLeft === 2 && enemyLeft !== 2 && g.type === 'pair') v += 30 - g.rank * 3;
      // 守門員不該送小單張給地主過橋
      if (roleOf(s.seat, s.landlord) === 'gatekeeper' && (g.type === 'single' || g.type === 'pair') && mateLeft > 2) {
        v += g.rank < R10 ? -3 : g.rank <= RK ? 1.5 : 0;
      }
    }
    out.push({ move: g, score: v });
  }

  // 隊友剩一張：手上沒有散單也要拆出最小單張餵牌
  if (farmer && s.teamwork !== false && enemyLeft > 1) {
    if (mateLeft === 1) {
      const r = s.hand.findIndex((n, i) => n > 0 && n < 4 && i <= RQ);
      if (r >= 0 && !out.some((o) => o.move!.type === 'single' && o.move!.rank === r)) {
        out.push({ move: makeMove('single', r), score: 45 - r * 4 - 4 });
      }
    } else if (mateLeft === 2 && enemyLeft !== 2) {
      const r = s.hand.findIndex((n, i) => n >= 2 && n < 4 && i <= RQ);
      if (r >= 0 && !out.some((o) => o.move!.type === 'pair' && o.move!.rank === r)) {
        out.push({ move: makeMove('pair', r), score: 30 - r * 3 - 4 });
      }
    }
  }
  // 敵人報單而手上全是散單：把最大的單張以外的牌留在後面
  if (enemyLeft === 1 && out.every((o) => o.move!.type === 'single')) {
    let hi = RANKS - 1;
    while (hi > 0 && !s.hand[hi]) hi--;
    if (!out.some((o) => o.move!.rank === hi)) out.push({ move: makeMove('single', hi), score: 0 });
  }
  out.sort((a, b) => b.score - a.score);
  return out;
}

// ───────────────────────── 跟牌 ─────────────────────────

/** 跟牌評分：每個可壓的走法 + 「不要」（分數 0）。 */
export function scoreFollows(s: Situation): Scored[] {
  const prev = s.prev!;
  const base = evaluate(s.hand);
  const enemyLeft = minEnemyLeft(s);
  const farmer = s.seat !== s.landlord;
  const fromMate = farmer && s.prevSeat !== s.landlord;
  const handSize = total(s.hand);
  const role = roleOf(s.seat, s.landlord);
  const mateLeft = farmer ? s.left[teammateOf(s)]! : 99;
  const prevLeft = s.left[s.prevSeat]!;
  const out: Scored[] = [];

  for (const m of followMoves(s.hand, prev)) {
    if (m.size === handSize) {
      out.push({ move: m, score: 1000 });
      continue;
    }
    const after = evaluate(minus(s.hand, m.ranks));
    let v = after.score - base.score;
    const bomb = isBomb(m);

    if (fromMate) {
      v = scoreOverMate(s, m, v, after.turns, role, mateLeft, bomb);
      out.push({ move: m, score: v });
      continue;
    }

    v += 3; // 搶回牌權的節奏價值
    if (after.turns === 1) v += 14;
    else if (after.turns === 2) v += 5;

    if (bomb) {
      v += 2;
      if (after.turns <= 2) v += 14;
      if (enemyLeft <= 3) v += 14;
      else if (enemyLeft <= 6) v += 5;
      // 還沒到關鍵時刻，不為了一張小單牌丟炸彈
      if (enemyLeft > 8 && after.turns > 3) v -= 8;
    } else {
      // 對手才剛開始出小牌，別急著用王和 2 去壓
      const big = m.rank >= R2 && (m.type === 'single' || m.type === 'pair');
      if (big && prev.rank < RK && enemyLeft > 5 && after.turns > 3) v -= m.rank === RRJ ? 6 : 3.5;
      if (prevLeft <= 2) v += 14; // 對手快走完，必須攔
      else if (prevLeft <= 4) v += 5;
      // 對手報單/報雙：壓就要壓到他接不了
      if (enemyLeft === 1 && m.type === 'single') v += m.rank * 1.6;
      if (enemyLeft === 2 && m.type === 'pair') v += m.rank * 1.2;
      // 守門員頂牌：下一家就是地主，抬高門檻讓他不能用小牌順過
      if (role === 'gatekeeper' && s.teamwork !== false && (m.type === 'single' || m.type === 'pair')) {
        if (m.rank >= RJ && m.rank <= RA) v += 1.5;
      }
    }
    out.push({ move: m, score: v });
  }

  // 敵人的牌：後手隊友還有機會壓，跑牌手可以稍微放心讓牌
  out.push({ move: null, score: 0 });
  out.sort((a, b) => b.score - a.score);
  return out;
}

function scoreOverMate(
  s: Situation, m: Move, delta: number, turnsAfter: number, role: Role, mateLeft: number, bomb: boolean,
): number {
  if (bomb) return turnsAfter <= 1 ? 10 : -100; // 不炸隊友，除非炸完就能走
  const prev = s.prev!;
  const enemyLeft = s.left[s.landlord]!;
  if (s.teamwork === false) return delta - 4;
  if (turnsAfter === 1 && m.rank >= RK) return 8 + delta; // 接過來就能走完

  if (role === 'gatekeeper') {
    // 隊友（地主下家）出牌、下一個就是地主：頂牌的關鍵位置
    if (m.type === 'single' || m.type === 'pair') {
      const gap = m.type === 'single' ? RK : RQ;
      if (enemyLeft === 1 && m.type === 'single') return prev.rank >= RA ? -5 : m.rank * 2 + delta * 0.3;
      if (enemyLeft === 2 && m.type === 'pair') return prev.rank >= RK ? -5 : m.rank * 2 + delta * 0.3;
      if (mateLeft <= 2) return -20;
      if (prev.rank >= gap || m.rank > RA) return -20;
      const blockBonus = m.rank >= R10 ? 2.5 + (m.rank - R10) * 0.6 : -2;
      return delta + blockBonus - 1;
    }
    return mateLeft <= 5 ? -20 : delta - 6; // 隊友的順子、三帶：除非非常順手否則放行
  }
  // 地主下家：隊友出牌且地主已經放過，牌權穩在自己人手上
  if (mateLeft <= 4) return -20;
  if (turnsAfter <= 2 && delta >= TURN_COST) return delta - 4;
  if ((m.type === 'single' || m.type === 'pair') && m.rank <= RJ && delta >= TURN_COST + 1) return delta - TURN_COST;
  return -20;
}

// ───────────────────────── 決策入口 ─────────────────────────

export function rankedMoves(s: Situation): Scored[] {
  return s.prev ? scoreFollows(s) : scoreLeads(s);
}

/** 基礎策略的最佳走法；null 代表不要。 */
export function policyMove(s: Situation): Move | null {
  if (!s.prev) {
    const d = decompose(s.hand);
    if (d.turns === 1) return d.groups[0]!;
  }
  return rankedMoves(s)[0]!.move;
}

/** 供快取用的情境鍵（模擬器內部）。 */
export function handKey(c: Counts): number {
  return keyOf(c);
}
