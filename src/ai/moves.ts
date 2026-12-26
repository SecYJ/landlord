/**
 * 走法生成（以點數計數為基礎，不管花色）。
 *
 * - `allMoves`：窮舉所有合法走法（含全部帶牌組合），給殘局搜索與正確性測試用。
 * - `coreMoves`：只列主體，帶牌交給拆牌引擎挑最划算的，給策略與模擬用。
 */
import { RANKS, RA, R2, RBJ, RRJ, type RankIndex } from '../core/cards.ts';
import {
  beats, MIN_PAIRS, MIN_PLANE, MIN_STRAIGHT, type Pattern, type PatternType,
} from '../core/patterns.ts';

export type Counts = number[];

export interface Move extends Pattern {
  /** 實際打出的點數清單（含帶牌，可重複） */
  ranks: RankIndex[];
}

export function total(c: Counts): number {
  let n = 0;
  for (let i = 0; i < RANKS; i++) n += c[i]!;
  return n;
}

const POW8 = Array.from({ length: RANKS }, (_, i) => 8 ** i);

/** 計數 → 唯一數值鍵（每格 3 bits，共 45 bits，安全落在 double 內）。 */
export function keyOf(c: Counts): number {
  let k = 0;
  for (let i = 0; i < RANKS; i++) if (c[i]) k += c[i]! * POW8[i]!;
  return k;
}

export function minus(c: Counts, ranks: readonly RankIndex[]): Counts {
  const out = c.slice();
  for (let i = 0; i < ranks.length; i++) out[ranks[i]!]!--;
  return out;
}

export function body(type: PatternType, rank: number, len: number): RankIndex[] {
  const per = type === 'single' || type === 'straight' ? 1
    : type === 'pair' || type === 'pairs' ? 2
      : type === 'bomb' || type === 'four1' || type === 'four2' ? 4
        : 3;
  if (type === 'rocket') return [RBJ, RRJ];
  const out: number[] = [];
  for (let k = 0; k < len; k++) for (let j = 0; j < per; j++) out.push(rank + k);
  return out;
}

export function makeMove(type: PatternType, rank: number, len = 1, wings: readonly number[] = []): Move {
  const ranks = body(type, rank, len);
  for (const w of wings) ranks.push(w);
  return { type, rank, len, size: ranks.length, ranks };
}

/** 從 r 起，每格至少 need 張能連多長（最多到 A）。 */
function runLength(c: Counts, r: number, need: number): number {
  let n = 0;
  while (r + n <= RA && c[r + n]! >= need) n++;
  return n;
}

export function wingSpec(type: PatternType, len: number): { count: number; unit: 0 | 1 | 2 } {
  switch (type) {
    case 'triple1': return { count: 1, unit: 1 };
    case 'triple2': return { count: 1, unit: 2 };
    case 'plane1': return { count: len, unit: 1 };
    case 'plane2': return { count: len, unit: 2 };
    case 'four1': return { count: 2, unit: 1 };
    case 'four2': return { count: 2, unit: 2 };
    default: return { count: 0, unit: 0 };
  }
}

export interface Core { type: PatternType; rank: number; len: number }

const BODY_TYPES: readonly PatternType[] = ['triple', 'triple1', 'triple2'];

/** 首出時所有可能的主體（帶牌數量足夠才列入）。 */
export function leadCores(c: Counts): Core[] {
  const out: Core[] = [];
  const n = total(c);
  for (let r = 0; r < RANKS; r++) {
    const k = c[r]!;
    if (!k) continue;
    out.push({ type: 'single', rank: r, len: 1 });
    if (k >= 2) out.push({ type: 'pair', rank: r, len: 1 });
    if (k >= 3) {
      for (const type of BODY_TYPES) if (n >= 3 + wingCards(type, 1)) out.push({ type, rank: r, len: 1 });
    }
    if (k === 4) {
      out.push({ type: 'bomb', rank: r, len: 1 });
      if (n >= 6) out.push({ type: 'four1', rank: r, len: 1 });
      if (n >= 8) out.push({ type: 'four2', rank: r, len: 1 });
    }
    if (r <= RA) {
      const r1 = runLength(c, r, 1);
      for (let len = MIN_STRAIGHT; len <= r1; len++) out.push({ type: 'straight', rank: r, len });
      const r2 = runLength(c, r, 2);
      for (let len = MIN_PAIRS; len <= r2; len++) out.push({ type: 'pairs', rank: r, len });
      const r3 = runLength(c, r, 3);
      for (let len = MIN_PLANE; len <= r3; len++) {
        out.push({ type: 'plane', rank: r, len });
        if (n >= len * 4) out.push({ type: 'plane1', rank: r, len });
        if (n >= len * 5) out.push({ type: 'plane2', rank: r, len });
      }
    }
  }
  if (c[RBJ] && c[RRJ]) out.push({ type: 'rocket', rank: RBJ, len: 1 });
  return out;
}

function wingCards(type: PatternType, len: number): number {
  const w = wingSpec(type, len);
  return w.count * w.unit;
}

/** 能壓過 prev 的主體（含炸彈與王炸）。 */
export function followCores(c: Counts, prev: Pattern): Core[] {
  const out: Core[] = [];
  if (prev.type === 'rocket') return out;
  const { type, len } = prev;
  if (type !== 'bomb') {
    const per = type === 'single' || type === 'straight' ? 1
      : type === 'pair' || type === 'pairs' ? 2
        : type === 'four1' || type === 'four2' ? 4 : 3;
    const chain = type === 'straight' || type === 'pairs' || type === 'plane' || type === 'plane1' || type === 'plane2';
    const maxStart = chain ? RA - len + 1 : per === 1 ? RRJ : R2;
    if (total(c) >= prev.size) {
      for (let r = prev.rank + 1; r <= maxStart; r++) {
        let ok = true;
        for (let k = 0; k < len && ok; k++) ok = c[r + k]! >= per;
        if (ok) out.push({ type, rank: r, len });
      }
    }
  }
  for (let r = type === 'bomb' ? prev.rank + 1 : 0; r <= R2; r++) {
    if (c[r] === 4) out.push({ type: 'bomb', rank: r, len: 1 });
  }
  if (c[RBJ] && c[RRJ]) out.push({ type: 'rocket', rank: RBJ, len: 1 });
  return out;
}

/** 這手計數裡有沒有任何能壓過 prev 的牌（快速判定，不配置記憶體）。 */
export function canBeat(c: Counts, prev: Pattern): boolean {
  if (prev.type === 'rocket') return false;
  if (c[RBJ] && c[RRJ]) return true;
  for (let r = prev.type === 'bomb' ? prev.rank + 1 : 0; r <= R2; r++) if (c[r]! >= 4) return true;
  if (prev.type === 'bomb') return false;
  if (total(c) < prev.size) return false;
  for (const core of followCores(c, prev)) {
    if (core.type === 'bomb' || core.type === 'rocket') continue;
    if (wingChoices(c, core, true).length > 0) return true;
  }
  return false;
}

/** 給定主體，列出帶牌組合。firstOnly 時找到一組就停。 */
export function wingChoices(c: Counts, core: Core, firstOnly = false): number[][] {
  const { count, unit } = wingSpec(core.type, core.len);
  if (count === 0) return [[]];
  const rest = minus(c, body(core.type, core.rank, core.len));
  const out: number[][] = [];
  const pick: number[] = [];
  const rec = (from: number, need: number): void => {
    if (firstOnly && out.length) return;
    if (need === 0) {
      out.push(pick.slice());
      return;
    }
    for (let r = from; r < RANKS; r++) {
      if (unit === 2) {
        if (rest[r]! < 2) continue;
        pick.push(r, r);
        rest[r]! -= 2;
        rec(r + 1, need - 1);
        rest[r]! += 2;
        pick.length -= 2;
      } else {
        if (rest[r]! < 1) continue;
        // 三帶一不能帶同點數；兩張王不能同時當帶牌
        if (core.type === 'triple1' && r === core.rank) continue;
        if (r === RRJ && pick.includes(RBJ)) continue;
        pick.push(r);
        rest[r]!--;
        rec(r, need - 1);
        rest[r]!++;
        pick.pop();
      }
      if (firstOnly && out.length) return;
    }
  };
  rec(0, count);
  return out;
}

export function allMoves(c: Counts, prev: Pattern | null): Move[] {
  const out: Move[] = [];
  const cores = prev ? followCores(c, prev) : leadCores(c);
  for (const core of cores) {
    for (const w of wingChoices(c, core)) {
      const m = makeMove(core.type, core.rank, core.len, w);
      if (!prev || beats(m, prev)) out.push(m);
    }
  }
  return out;
}
