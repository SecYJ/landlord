import { countRanks, RA, RANKS, RBJ, RRJ, type Card, type RankIndex } from './cards.ts';

/** 全部 14 種合法牌型。 */
export type PatternType =
  | 'single' // 單張
  | 'pair' // 對子
  | 'triple' // 三張
  | 'triple1' // 三帶一
  | 'triple2' // 三帶二（帶一對）
  | 'straight' // 順子
  | 'pairs' // 連對
  | 'plane' // 飛機不帶
  | 'plane1' // 飛機帶單
  | 'plane2' // 飛機帶對
  | 'four1' // 四帶二單
  | 'four2' // 四帶兩對
  | 'bomb' // 炸彈
  | 'rocket'; // 王炸

export const PATTERN_TYPES: readonly PatternType[] = [
  'single', 'pair', 'triple', 'triple1', 'triple2', 'straight', 'pairs',
  'plane', 'plane1', 'plane2', 'four1', 'four2', 'bomb', 'rocket',
];

export const PATTERN_NAMES: Record<PatternType, string> = {
  single: '單張',
  pair: '對子',
  triple: '三張',
  triple1: '三帶一',
  triple2: '三帶二',
  straight: '順子',
  pairs: '連對',
  plane: '飛機',
  plane1: '飛機帶單',
  plane2: '飛機帶對',
  four1: '四帶二',
  four2: '四帶兩對',
  bomb: '炸彈',
  rocket: '王炸',
};

export interface Pattern {
  type: PatternType;
  /** 主體的最小點數（單張/對子就是該點數）。同牌型、同長度時只比這個。 */
  rank: RankIndex;
  /** 主體長度：順子張數、連對對數、飛機的三張組數；其他牌型為 1。 */
  len: number;
  /** 總張數 */
  size: number;
}

/** 順子/連對/飛機的主體最多到 A，不含 2 與王。 */
export const SEQ_MAX_RANK = RA;
export const MIN_STRAIGHT = 5;
export const MIN_PAIRS = 3;
export const MIN_PLANE = 2;

function p(type: PatternType, rank: number, len: number, size: number): Pattern {
  return { type, rank, len, size };
}

/**
 * 回傳一組點數計數的所有合法解讀。同一組牌可能有多種解讀，
 * 例如 333444555666 可以是四連飛機，也可以是「444555666 帶 333」的三連飛機帶單。
 */
export function interpretCounts(c: readonly number[]): Pattern[] {
  let size = 0;
  let distinct = 0;
  let maxCount = 0;
  let lo = -1;
  let hi = -1;
  for (let r = 0; r < RANKS; r++) {
    const n = c[r]!;
    if (!n) continue;
    size += n;
    distinct++;
    if (n > maxCount) maxCount = n;
    if (lo < 0) lo = r;
    hi = r;
  }
  const out: Pattern[] = [];
  if (size === 0) return out;

  if (size === 1) out.push(p('single', lo, 1, 1));
  if (size === 2) {
    if (distinct === 1) out.push(p('pair', lo, 1, 2));
    else if (c[RBJ] === 1 && c[RRJ] === 1) out.push(p('rocket', RBJ, 1, 2));
  }
  if (size === 3 && distinct === 1) out.push(p('triple', lo, 1, 3));
  if (size === 4 && distinct === 1) out.push(p('bomb', lo, 1, 4));

  const contiguous = hi <= SEQ_MAX_RANK && hi - lo + 1 === distinct;
  if (contiguous) {
    const uniform = size === distinct * maxCount;
    if (uniform && maxCount === 1 && distinct >= MIN_STRAIGHT) {
      out.push(p('straight', lo, distinct, size));
    }
    if (uniform && maxCount === 2 && distinct >= MIN_PAIRS) {
      out.push(p('pairs', lo, distinct, size));
    }
    if (uniform && maxCount === 3 && distinct >= MIN_PLANE) {
      out.push(p('plane', lo, distinct, size));
    }
  }

  // 帶牌類：兩張王不可以一起當作「帶的單牌」，避免白白拆掉王炸又產生歧義。
  const bothJokers = c[RBJ]! > 0 && c[RRJ]! > 0;

  if (maxCount >= 3) {
    // n 組三張（n = 1 即三帶一 / 三帶二）
    for (const wing of [1, 2] as const) {
      const unit = 3 + wing;
      if (size % unit !== 0) continue;
      const n = size / unit;
      for (let start = SEQ_MAX_RANK + 1; start >= 0; start--) {
        if (n > 1 && start + n - 1 > SEQ_MAX_RANK) continue;
        let ok = true;
        for (let k = 0; k < n && ok; k++) ok = c[start + k]! >= 3;
        if (!ok) continue;
        if (!wingsOk(c, start, n, wing, bothJokers)) continue;
        if (n === 1) out.push(p(wing === 1 ? 'triple1' : 'triple2', start, 1, size));
        else out.push(p(wing === 1 ? 'plane1' : 'plane2', start, n, size));
      }
    }
  }

  if (maxCount === 4 && (size === 6 || size === 8)) {
    for (let r = RANKS - 3; r >= 0; r--) {
      if (c[r] !== 4) continue;
      if (size === 6 && !bothJokers) out.push(p('four1', r, 1, 6));
      if (size === 8) {
        let pairs = 0;
        for (let k = 0; k < RANKS; k++) if (k !== r && c[k] === 2) pairs++;
        if (pairs === 2) out.push(p('four2', r, 1, 8));
      }
    }
  }
  return out;
}

function wingsOk(
  c: readonly number[],
  start: number,
  n: number,
  wing: 1 | 2,
  bothJokers: boolean,
): boolean {
  if (wing === 1) {
    if (bothJokers) return false;
    // 單組三帶一不可以帶同點數（那是炸彈）
    return !(n === 1 && c[start] === 4);
  }
  // 帶對：每一對都必須是不同點數的完整對子
  let pairs = 0;
  for (let r = 0; r < RANKS; r++) {
    const left = c[r]! - (r >= start && r < start + n ? 3 : 0);
    if (left === 0) continue;
    if (left !== 2) return false;
    pairs++;
  }
  return pairs === n;
}

export function interpret(cards: readonly Card[]): Pattern[] {
  return interpretCounts(countRanks(cards));
}

const PRIORITY: Record<PatternType, number> = {
  rocket: 14, bomb: 13, plane: 12, straight: 11, pairs: 10, plane2: 9, plane1: 8,
  four2: 7, four1: 6, triple2: 5, triple1: 4, triple: 3, pair: 2, single: 1,
};

/** 首出時採用的主要解讀：優先較「完整」的牌型，再取主體點數大的。 */
export function identify(cards: readonly Card[]): Pattern | null {
  return identifyCounts(countRanks(cards));
}

export function identifyCounts(c: readonly number[]): Pattern | null {
  let best: Pattern | null = null;
  for (const q of interpretCounts(c)) {
    if (
      !best ||
      PRIORITY[q.type] > PRIORITY[best.type] ||
      (q.type === best.type && q.rank > best.rank)
    ) {
      best = q;
    }
  }
  return best;
}

/** a 能不能壓過 b。 */
export function beats(a: Pattern, b: Pattern): boolean {
  if (b.type === 'rocket') return false;
  if (a.type === 'rocket') return true;
  if (a.type === 'bomb') return b.type !== 'bomb' || a.rank > b.rank;
  return a.type === b.type && a.len === b.len && a.size === b.size && a.rank > b.rank;
}

/**
 * 核心出牌驗證：回傳這手牌在目前情境下的解讀，非法則回傳 null。
 * prev 為 null 代表首出（擁有牌權）。
 */
export function validatePlay(cards: readonly Card[], prev: Pattern | null): Pattern | null {
  if (cards.length === 0) return null;
  if (new Set(cards).size !== cards.length) return null;
  if (!prev) return identify(cards);
  let best: Pattern | null = null;
  for (const q of interpret(cards)) {
    if (beats(q, prev) && (!best || q.rank > best.rank)) best = q;
  }
  return best;
}

export function describe(pt: Pattern): string {
  return PATTERN_NAMES[pt.type];
}
