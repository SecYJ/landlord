/**
 * 最優拆牌引擎。
 *
 * 對一手牌，窮舉所有「順子 / 連對 / 飛機」的互斥選法，剩下的牌用封閉規則
 * 拆成炸彈、三帶、對子、單張，取總分最高的方案：
 *
 *     總分 = Σ 每組的控制權價值 − 手數 × TURN_COST
 *
 * 控制權價值讓 2、王、炸彈捨不得亂拆；手數成本讓零碎的牌傾向併進順子。
 * 結果以計數鍵快取，模擬中大量重複的子手牌幾乎都是 O(1) 命中。
 */
import { RANKS, RA, R2, RBJ, RRJ } from '../core/cards.ts';
import { MIN_PAIRS, MIN_PLANE, MIN_STRAIGHT } from '../core/patterns.ts';
import { keyOf, makeMove, type Counts, type Move } from './moves.ts';

export const TURN_COST = 7;

/** 單張、對子、三張的控制權價值：10 為中性點，越大越可能拿回牌權。 */
const RANK_VALUE = [-7, -6, -5, -4, -3, -2, -1, 0, 1, 2, 3, 4, 5.5, 6.5, 8];
const ROCKET_VALUE = 20;
const bombValue = (r: number): number => 9 + r * 0.8;
const chainValue = (top: number): number => Math.max(0, (top - 7) * 0.6);

export function rankValue(r: number): number {
  return RANK_VALUE[r]!;
}

export interface Decomposition {
  score: number;
  /** 出完需要的手數（炸彈、王炸各算一手） */
  turns: number;
  groups: Move[];
}

/** 序列碼：kind(0 順子 1 連對 2 飛機) * 256 + rank * 16 + len */
type SeqCode = number;

interface CacheEntry {
  score: number;
  turns: number;
  seqs: SeqCode[];
  groups: Move[] | null;
}

const MAX_CACHE = 400_000;
const MAX_LEAVES = 6000;
let cache = new Map<number, CacheEntry>();

let leafScore = 0;
let leafTurns = 0;
const loose = new Array<number>(40).fill(0); // 帶牌候選的價值（編碼 value*2+isPair 用平行陣列）
const looseRank = new Array<number>(40).fill(0);
const looseUnit = new Array<number>(40).fill(0);

/**
 * 對「已拿掉序列」的剩牌做封閉式評估。planes 是已選飛機的長度清單。
 * out 不為 null 時同時產出實際分組。
 */
function evalLeaf(c: Counts, seqs: readonly SeqCode[], out: Move[] | null): void {
  let score = 0;
  let turns = 0;
  let nLoose = 0;
  let nTriples = 0;
  const triples: number[] = [];
  let quads = 0;
  let quadRank = -1;

  // 鬆散的單張與對子由小到大蒐集：越小的越該被帶走
  for (let r = 0; r <= R2; r++) {
    const k = c[r]!;
    if (k === 1 || k === 2) {
      loose[nLoose] = RANK_VALUE[r]!;
      looseRank[nLoose] = r;
      looseUnit[nLoose] = k;
      nLoose++;
    } else if (k === 3) {
      triples.push(r);
      nTriples++;
    } else if (k === 4) {
      quads++;
      quadRank = r;
      score += bombValue(r);
      turns++;
      if (out) out.push(makeMove('bomb', r));
    }
  }
  if (c[RBJ] && c[RRJ]) {
    score += ROCKET_VALUE;
    turns++;
    if (out) out.push(makeMove('rocket', RBJ));
  } else if (c[RBJ] || c[RRJ]) {
    const r = c[RBJ] ? RBJ : RRJ;
    loose[nLoose] = RANK_VALUE[r]!;
    looseRank[nLoose] = r;
    looseUnit[nLoose] = 1;
    nLoose++;
  }

  // 帶牌只吃「小於 2」的鬆散牌，除非帶完就能走完。
  const used = usedFlags;
  for (let i = 0; i < nLoose; i++) used[i] = 0;

  for (let i = 0; i < seqs.length; i++) {
    const code = seqs[i]!;
    const kind = code >> 8;
    const rank = (code >> 4) & 15;
    const len = code & 15;
    score += chainValue(rank + len - 1) + (kind === 2 ? 1 : 0);
    turns++;
    if (kind !== 2) {
      if (out) out.push(makeMove(kind === 0 ? 'straight' : 'pairs', rank, len));
      continue;
    }
    // 飛機：湊 len 個同類帶牌，先看單張、再看對子、最後把對子拆成單張
    const s = pickWings(nLoose, len, 1);
    const p = s ? null : pickWings(nLoose, len, 2);
    const w = s ?? p;
    if (w) {
      for (const j of w) used[j] = 1;
      if (out) {
        const wings: number[] = [];
        for (const j of w) for (let u = 0; u < looseUnit[j]!; u++) wings.push(looseRank[j]!);
        out.push(makeMove(s ? 'plane1' : 'plane2', rank, len, wings));
      }
    } else {
      let split: number[] | null = null;
      if (len % 2 === 0) split = pickWings(nLoose, len / 2, 2);
      if (split) {
        for (const j of split) used[j] = 1;
        if (out) {
          const wings: number[] = [];
          for (const j of split) wings.push(looseRank[j]!, looseRank[j]!);
          out.push(makeMove('plane1', rank, len, wings));
        }
      } else if (out) out.push(makeMove('plane', rank, len));
    }
  }

  for (let t = 0; t < nTriples; t++) {
    const r = triples[t]!;
    score += RANK_VALUE[r]!;
    turns++;
    let w = -1;
    for (let j = 0; j < nLoose; j++) {
      if (!used[j] && looseRank[j]! < R2) {
        w = j;
        break;
      }
    }
    if (w >= 0) {
      used[w] = 1;
      if (out) {
        const lr = looseRank[w]!;
        out.push(looseUnit[w] === 1 ? makeMove('triple1', r, 1, [lr]) : makeMove('triple2', r, 1, [lr, lr]));
      }
    } else if (out) out.push(makeMove('triple', r));
  }

  let left = 0;
  let leftCost = 0;
  let units = 0;
  let allPairs = true;
  for (let j = 0; j < nLoose; j++) {
    if (used[j]) continue;
    left++;
    units += looseUnit[j]!;
    if (looseUnit[j] !== 2) allPairs = false;
    leftCost += loose[j]!;
  }
  // 只剩四張 + 兩個零頭：四帶二一手走完，比留炸彈再補兩手好
  if (quads === 1 && turns === 1 && left > 0 && (units === 2 || (left === 2 && allPairs))) {
    const jokers = left === 2 && c[RBJ]! + c[RRJ]! === 2;
    if (!jokers) {
      if (out) {
        out.length = 0;
        const wings: number[] = [];
        for (let j = 0; j < nLoose; j++) for (let u = 0; u < looseUnit[j]!; u++) wings.push(looseRank[j]!);
        out.push(makeMove(units === 2 ? 'four1' : 'four2', quadRank, 1, wings));
      }
      leafScore = RANK_VALUE[quadRank]! + 4 - TURN_COST;
      leafTurns = 1;
      return;
    }
  }
  score += leftCost;
  turns += left;
  if (out) {
    for (let j = 0; j < nLoose; j++) {
      if (!used[j]) out.push(makeMove(looseUnit[j] === 1 ? 'single' : 'pair', looseRank[j]!));
    }
  }
  leafScore = score - turns * TURN_COST;
  leafTurns = turns;
}

const usedFlags = new Array<number>(40).fill(0);

function pickWings(nLoose: number, need: number, unit: number): number[] | null {
  const picked: number[] = [];
  for (let j = 0; j < nLoose && picked.length < need; j++) {
    if (!usedFlags[j] && looseUnit[j] === unit && looseRank[j]! < R2) picked.push(j);
  }
  return picked.length === need ? picked : null;
}

function search(c: Counts): CacheEntry {
  const best: CacheEntry = { score: -Infinity, turns: 99, seqs: [], groups: null };
  const stack: SeqCode[] = [];
  const work = c.slice();
  let leaves = 0;

  const visit = (minCode: number): void => {
    if (leaves++ > MAX_LEAVES) return;
    evalLeaf(work, stack, null);
    if (leafScore > best.score || (leafScore === best.score && leafTurns < best.turns)) {
      best.score = leafScore;
      best.turns = leafTurns;
      best.seqs = stack.slice();
    }
    // 依序列碼遞增選取，避免同一組選法被重複走訪
    for (let kind = minCode >> 8; kind < 3; kind++) {
      const need = kind + 1;
      const minLen = kind === 0 ? MIN_STRAIGHT : kind === 1 ? MIN_PAIRS : MIN_PLANE;
      const startRank = kind === minCode >> 8 ? (minCode >> 4) & 15 : 0;
      for (let r = startRank; r + minLen - 1 <= RA; r++) {
        let n = 0;
        while (r + n <= RA && work[r + n]! >= need) n++;
        for (let len = minLen; len <= n; len++) {
          const code = kind * 256 + r * 16 + len;
          if (code < minCode) continue;
          for (let k = 0; k < len; k++) work[r + k]! -= need;
          stack.push(code);
          visit(code);
          stack.pop();
          for (let k = 0; k < len; k++) work[r + k]! += need;
        }
      }
    }
  };
  visit(0);
  return best;
}

function lookup(c: Counts): CacheEntry {
  const key = keyOf(c);
  let e = cache.get(key);
  if (!e) {
    e = key === 0 ? { score: 0, turns: 0, seqs: [], groups: [] } : search(c);
    if (cache.size >= MAX_CACHE) cache = new Map();
    cache.set(key, e);
  }
  return e;
}

/** 只要分數與手數（熱路徑）。 */
export function evaluate(c: Counts): { score: number; turns: number } {
  return lookup(c);
}

/** 完整拆牌方案。 */
export function decompose(c: Counts): Decomposition {
  const e = lookup(c);
  if (!e.groups) {
    const rest = c.slice();
    for (const code of e.seqs) {
      const need = (code >> 8) + 1;
      const rank = (code >> 4) & 15;
      const len = code & 15;
      for (let k = 0; k < len; k++) rest[rank + k]! -= need;
    }
    const groups: Move[] = [];
    evalLeaf(rest, e.seqs, groups);
    e.groups = groups;
  }
  return e as Decomposition;
}

export function clearDecompositionCache(): void {
  cache = new Map();
}

/**
 * 為指定主體挑最不心疼的帶牌：優先帶走拆牌方案裡的小單張/小對子，
 * 不夠才拆大的。湊不出來回傳 null。
 */
export function bestWings(rest: Counts, count: number, unit: 1 | 2, exclude = -1): number[] | null {
  if (count === 0) return [];
  const groups = decompose(rest).groups;
  const picked: number[] = [];
  const left = rest.slice();
  if (exclude >= 0) left[exclude] = 0;

  const take = (r: number): boolean => {
    if (left[r]! < unit) return false;
    if (unit === 1 && ((r === RRJ && picked.includes(RBJ)) || (r === RBJ && picked.includes(RRJ)))) return false;
    if (unit === 2 && picked.includes(r)) return false;
    left[r]! -= unit;
    for (let u = 0; u < unit; u++) picked.push(r);
    return true;
  };
  const done = (): boolean => picked.length === count * unit;

  // 第一輪：拆牌方案中本來就鬆散、且小於 2 的牌
  const looseRanks: number[] = [];
  for (const g of groups) {
    if (unit === 1) {
      if (g.type === 'single') looseRanks.push(g.rank);
      else if (g.type === 'triple1' || g.type === 'plane1') looseRanks.push(...g.ranks.slice(g.len * 3));
    } else if (g.type === 'pair') looseRanks.push(g.rank);
    else if (g.type === 'triple2' || g.type === 'plane2') {
      for (let i = g.len * 3; i < g.ranks.length; i += 2) looseRanks.push(g.ranks[i]!);
    }
  }
  looseRanks.sort((a, b) => a - b);
  for (const r of looseRanks) {
    if (done()) return picked;
    if (r < R2) take(r);
  }
  if (done()) return picked;
  // 第二輪：由低到高拆對子/三張，最後才動炸彈與大牌
  for (const allowBig of [false, true]) {
    for (let r = 0; r < RANKS; r++) {
      const big = r >= R2 || rest[r] === 4;
      if (big !== allowBig) continue;
      while (!done() && take(r)) { /* 同點數可重複帶單 */ }
      if (done()) return picked;
    }
  }
  return done() ? picked : null;
}
