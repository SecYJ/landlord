/**
 * AI 決策引擎總入口。
 *
 * 決策順序：
 *   1. 一手走完 → 直接出
 *   2. 必勝路線搜尋（不論對手牌怎麼分都贏）→ 照走
 *   3. 基礎策略給所有候選走法打先驗分
 *   4. 依記牌結果抽樣「可能的牌況」，對每個候選做蒙地卡羅模擬；
 *      進入殘局的牌況改用 Alpha-Beta 精確求解
 *   5. 取期望效益最高者
 *
 * 引擎只接受 PlayerView（公開資訊 + 自己手牌），結構上無法偷看別人的牌。
 */
import { countRanks, pickCards, RANKS, R2, RBJ, RRJ, RK, type Card } from '../core/cards.ts';
import { toBeat, type PlayerView } from '../core/game.ts';
import type { Rng } from '../core/rng.ts';
import type { DoubleChoice } from '../core/settle.ts';
import * as bidding from './bidding.ts';
import { decompose } from './decompose.ts';
import { findSureWin, NodeBudget, solve } from './endgame.ts';
import { LEVELS, type LevelConfig, type LevelId } from './levels.ts';
import { allMoves, leadCores, total, type Counts, type Move } from './moves.ts';
import { completeCore, isBomb, isEnemy, rankedMoves, type Scored, type Situation } from './policy.ts';
import { cloneWorld, makeWorld, rollout, step, type World } from './sim.ts';
import { blurUnseen, track } from './tracker.ts';

export interface Decision {
  cards: Card[];
  /** 決策依據，方便除錯與測試 */
  via: 'finish' | 'sure-win' | 'policy' | 'search';
  winRate?: number;
}

export interface ThinkOptions {
  rng: Rng;
  /** 互動模式帶入時鐘以限制思考時間；壓測省略，結果可完全重現 */
  now?: () => number;
}

export function decideBid(view: PlayerView, level: LevelId, rng: Rng): boolean {
  return bidding.decideBid(view, LEVELS[level], rng);
}

export function decideDouble(view: PlayerView, level: LevelId, rng: Rng): DoubleChoice {
  return bidding.decideDouble(view, LEVELS[level], rng);
}

export function situationOf(view: PlayerView, unseen: Counts, teamwork = true): Situation {
  const prev = toBeat(view, view.seat);
  return {
    seat: view.seat,
    landlord: view.landlord!,
    left: view.counts,
    hand: countRanks(view.hand),
    prev,
    prevSeat: view.last?.seat ?? view.seat,
    unseen,
    teamwork,
  };
}

export function decidePlay(view: PlayerView, level: LevelId, opts: ThinkOptions): Decision {
  return think(view, LEVELS[level], opts);
}

export function think(view: PlayerView, cfg: LevelConfig, opts: ThinkOptions): Decision {
  const hand = countRanks(view.hand);
  const size = view.hand.length;
  const prev = toBeat(view, view.seat);
  const answer = (m: Move | null, via: Decision['via'], winRate?: number): Decision => ({
    cards: m ? pickCards(view.hand, m.ranks) : [], via, winRate,
  });

  const legal = allMoves(hand, prev);
  if (prev && legal.length === 0) return answer(null, 'policy');
  const finish = legal.find((m) => m.size === size);
  if (finish) return answer(finish, 'finish');
  if (!prev && legal.length === 1) return answer(legal[0]!, 'policy');

  const tracker = track(view);
  const unseen = cfg.forget > 0 ? blurUnseen(tracker.unseen, hand, cfg.forget, opts.rng) : tracker.unseen;
  const sit = situationOf(view, unseen, cfg.teamwork);
  const maxOther = Math.max(...view.counts.filter((_, s) => s !== view.seat));

  if (size <= cfg.sureWinAt) {
    const sure = findSureWin(hand, prev, unseen, maxOther);
    if (sure) return answer(sure, 'sure-win', 1);
  }

  const ranked = rankedMoves(sit);
  if (cfg.worlds === 0) return answer(pickNoisy(ranked, cfg.noise, opts.rng), 'policy');

  const cands = candidates(ranked, sit, cfg.candidates);
  if (cands.length === 1) return answer(cands[0]!.move, 'policy');
  const r = searchCandidates(view, sit, tracker.knownLandlord, cands, cfg, opts);
  return answer(r.move, 'search', r.winRate);
}

function pickNoisy(ranked: Scored[], noise: number, rng: Rng): Move | null {
  let best = ranked[0]!;
  let bestV = -Infinity;
  for (const s of ranked) {
    // 擾動只在合理分數區間內作用，明顯的爛棋不會因此被選中
    if (s.score < ranked[0]!.score - noise * 2) continue;
    const v = s.score + (rng() - 0.5) * 2 * noise;
    if (v > bestV) {
      bestV = v;
      best = s;
    }
  }
  return best.move;
}

/** 候選走法 = 策略排序的前段 + 拆牌方案以外的替代打法。 */
function candidates(ranked: Scored[], sit: Situation, cap: number): Scored[] {
  const out = ranked.slice(0, cap);
  const seen = new Set(out.map((s) => moveKey(s.move)));
  const push = (m: Move | null, score: number): void => {
    const k = moveKey(m);
    if (!m || seen.has(k)) return;
    seen.add(k);
    out.push({ move: m, score });
  };
  if (!sit.prev) {
    const floor = ranked[ranked.length - 1]!.score;
    const base = decompose(sit.hand).score;
    const extra: Scored[] = [];
    for (const core of leadCores(sit.hand)) {
      const m = completeCore(sit.hand, core);
      if (!m || seen.has(moveKey(m))) continue;
      const rest = sit.hand.slice();
      for (const r of m.ranks) rest[r]!--;
      extra.push({ move: m, score: decompose(rest).score - base - (isBomb(m) ? 20 : 0) });
    }
    extra.sort((a, b) => b.score - a.score);
    for (const e of extra.slice(0, Math.ceil(cap / 2))) push(e.move, floor - 1);
  } else if (!out.some((s) => s.move === null)) {
    out.push({ move: null, score: 0 });
  }
  return out;
}

const moveKey = (m: Move | null): string => (m ? `${m.type}:${m.ranks.join('.')}` : 'pass');

// ───────────────────────── 牌況抽樣 ─────────────────────────

interface Sampled { hands: [Counts, Counts, Counts]; weight: number }

function sampleWorld(view: PlayerView, unseen: Counts, known: Counts, cfg: LevelConfig, rng: Rng): Sampled {
  const hands: [Counts, Counts, Counts] = [
    new Array(RANKS).fill(0), new Array(RANKS).fill(0), new Array(RANKS).fill(0),
  ];
  hands[view.seat] = countRanks(view.hand);
  const a = (view.seat + 1) % 3;
  const b = (view.seat + 2) % 3;
  const need = [0, 0, 0];
  need[a] = view.counts[a]!;
  need[b] = view.counts[b]!;
  const pool: number[] = [];
  const lord = view.landlord!;
  for (let r = 0; r < RANKS; r++) {
    let n = unseen[r]!;
    if (lord !== view.seat && known[r]) {
      hands[lord]![r]! += known[r]!;
      need[lord]! -= known[r]!;
      n -= known[r]!;
    }
    for (let k = 0; k < n; k++) pool.push(r);
  }
  // 洗牌後依需求切開
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    const t = pool[i]!;
    pool[i] = pool[j]!;
    pool[j] = t;
  }
  let k = 0;
  for (let i = 0; i < need[a]!; i++) hands[a]![pool[k++]!]!++;
  for (let i = 0; i < need[b]!; i++) hands[b]![pool[k++]!]!++;
  return { hands, weight: cfg.inference ? plausibility(view, hands) : 1 };
}

/**
 * 這個抽樣牌況有多符合對手至今的行為。
 * 例：對手面對敵方的小單張選擇「不要」，那他手上多半沒有閒置的中等單張。
 */
function plausibility(view: PlayerView, hands: [Counts, Counts, Counts]): number {
  const lord = view.landlord!;
  let w = 1;
  // 由後往前還原每家在當時的手牌
  const then: Counts[] = hands.map((h) => h.slice());
  const h = view.history;
  let steps = 0;
  for (let i = h.length - 1; i >= 0 && steps < 24; i--, steps++) {
    const ev = h[i]!;
    if (ev.cards.length) {
      for (const c of ev.cards) then[ev.seat]![countIndex(c)]!++;
      continue;
    }
    if (ev.seat === view.seat) continue;
    // 找出他當時放過的那手牌
    let j = i - 1;
    while (j >= 0 && h[j]!.cards.length === 0) j--;
    const target = h[j]?.pattern;
    if (!target || !isEnemy(ev.seat, h[j]!.seat, lord)) continue;
    const mine = then[ev.seat]!;
    if (target.type === 'single' && target.rank < RK) {
      for (let r = target.rank + 1; r <= R2; r++) {
        if (mine[r] === 1) {
          w *= r <= RK ? 0.62 : 0.8;
          break;
        }
      }
    } else if (target.type === 'pair' && target.rank < RK) {
      for (let r = target.rank + 1; r <= RK; r++) {
        if (mine[r] === 2) {
          w *= 0.6;
          break;
        }
      }
    }
  }
  // 主動叫/搶到地主的人，大牌通常偏多
  if (lord !== view.seat && view.bids.length) {
    const big = then[lord]![R2]! + then[lord]![RBJ]! * 1.5 + then[lord]![RRJ]! * 1.5;
    w *= 0.55 + Math.min(4, big) * 0.2;
  }
  return w;
}

const countIndex = (c: Card): number => (c < 52 ? c >> 2 : c === 52 ? RBJ : RRJ);

// ───────────────────────── 蒙地卡羅 + 殘局求解 ─────────────────────────

interface Tally { move: Move | null; prior: number; sum: number; wins: number; n: number; alive: boolean }

function searchCandidates(
  view: PlayerView, sit: Situation, known: Counts, cands: Scored[], cfg: LevelConfig, opts: ThinkOptions,
): { move: Move | null; winRate: number } {
  const lord = view.landlord!;
  const mine = view.seat === lord;
  const start = opts.now?.() ?? 0;
  const tallies: Tally[] = cands.map((c) => ({ move: c.move, prior: c.score, sum: 0, wins: 0, n: 0, alive: true }));

  const cardsLeft = view.counts[0] + view.counts[1] + view.counts[2];
  const endgame = cfg.solveHand > 0 && cardsLeft <= cfg.solveTotal && total(sit.hand) <= cfg.solveHand;

  // 有推測能力時先多抽一倍牌況，再留下最合理的那些
  const wanted = cfg.worlds;
  const { unseen } = track(view);
  const pool: Sampled[] = [];
  const draws = cfg.inference ? wanted * 2 : wanted;
  for (let i = 0; i < draws; i++) pool.push(sampleWorld(view, unseen, known, cfg, opts.rng));
  const worlds = cfg.inference ? resample(pool, wanted, opts.rng) : pool;

  for (let i = 0; i < worlds.length; i++) {
    const hands = worlds[i]!.hands;
    const root: World = makeWorld(hands, lord, view.seat, sit.prev, sit.prevSeat, passesOf(view));
    // 同一牌況的候選走法共用置換表與節點預算
    const table = new Map<string, boolean>();
    const budget = endgame ? new NodeBudget(cfg.solveNodes) : null;
    for (const t of tallies) {
      if (!t.alive) continue;
      const w = cloneWorld(root);
      step(w, t.move);
      let bombs = t.move && isBomb(t.move) ? 1 : 0;
      let exact: boolean | null = null;
      if (budget && budget.left > 0) exact = solve(cloneWorld(w), budget, table);
      const o = rollout(w);
      bombs += o.bombs;
      const simWin = o.landlordWon === mine ? 1 : 0;
      // 完全資訊解會高估「剛好知道對手牌」的打法，與模擬結果折衷
      const win = exact === null ? simWin : (exact === mine ? 1 : 0) * cfg.exactWeight + simWin * (1 - cfg.exactWeight);
      t.wins += win;
      t.sum += (win * 2 - 1) * (1 + Math.min(3, bombs) * 0.3);
      t.n++;
    }
    // 逐步淘汰明顯落後的候選，把算力留給接近的選擇
    const done = i + 1;
    if (done === Math.floor(worlds.length / 3) || done === Math.floor((worlds.length * 2) / 3)) {
      prune(tallies, done);
    }
    if (opts.now && done >= 8 && opts.now() - start > cfg.timeBudget) break;
  }

  let best = tallies[0]!;
  let bestV = -Infinity;
  const priors = tallies.map((t) => t.prior);
  const hi = Math.max(...priors);
  for (const t of tallies) {
    if (!t.alive || t.n === 0) continue;
    // 先驗只用來打破平手：差距最多折算 0.06 的期望效益
    const v = t.sum / t.n - Math.min(0.06, (hi - t.prior) * 0.004);
    if (v > bestV) {
      bestV = v;
      best = t;
    }
  }
  return { move: best.move, winRate: best.wins / Math.max(1, best.n) };
}

function prune(tallies: Tally[], done: number): void {
  const alive = tallies.filter((t) => t.alive);
  if (alive.length <= 2 || done < 4) return;
  const best = Math.max(...alive.map((t) => t.sum / t.n));
  const margin = 1.6 / Math.sqrt(done);
  for (const t of alive) if (t.sum / t.n < best - margin) t.alive = false;
}

function resample(pool: Sampled[], n: number, rng: Rng): Sampled[] {
  const sum = pool.reduce((s, w) => s + w.weight, 0);
  const out: Sampled[] = [];
  // 系統性重抽樣，變異較低
  let u = rng() / n;
  let acc = 0;
  let i = 0;
  for (let k = 0; k < n; k++) {
    while (i < pool.length - 1 && acc + pool[i]!.weight / sum < u) {
      acc += pool[i]!.weight / sum;
      i++;
    }
    out.push(pool[i]!);
    u += 1 / n;
  }
  return out;
}

function passesOf(view: PlayerView): number {
  let n = 0;
  for (let i = view.history.length - 1; i >= 0 && view.history[i]!.cards.length === 0; i--) n++;
  return view.last ? Math.min(1, n) : 0;
}

// ───────────────────────── 玩家提示 ─────────────────────────

/** 依推薦順序列出玩家可出的牌；第一個是 AI 首選。 */
export function hints(view: PlayerView): Card[][] {
  const hand = countRanks(view.hand);
  const prev = toBeat(view, view.seat);
  const legal = allMoves(hand, prev);
  if (!legal.length) return [];
  const t = track(view);
  const sit = situationOf(view, t.unseen);
  const out: Move[] = [];
  const seen = new Set<string>();
  const push = (m: Move | null): void => {
    if (!m || seen.has(moveKey(m))) return;
    seen.add(moveKey(m));
    out.push(m);
  };
  const finish = legal.find((m) => m.size === view.hand.length);
  if (finish) push(finish);
  const maxOther = Math.max(...view.counts.filter((_, s) => s !== view.seat));
  push(findSureWin(hand, prev, t.unseen, maxOther, 2000));
  const ranked = rankedMoves(sit);
  for (const s of ranked) if (s.move && !isBomb(s.move)) push(s.move);
  for (const s of ranked) push(s.move);
  return out.map((m) => pickCards(view.hand, m.ranks));
}
