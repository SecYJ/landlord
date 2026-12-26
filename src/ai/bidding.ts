/**
 * 叫牌與加倍評估。
 *
 * 先由手牌特徵（大牌、炸彈、總手數、單牌缺陷）估出當地主的勝率；
 * 高階 Bot 再用抽樣牌況實際模擬修正。係數由 scripts/calibrate-bidding.ts 迴歸得出。
 */
import { countRanks, RANKS, R10, R2, RA, RBJ, RRJ, type Card } from '../core/cards.ts';
import type { PlayerView } from '../core/game.ts';
import { shuffle, type Rng } from '../core/rng.ts';
import type { DoubleChoice } from '../core/settle.ts';
import { decompose } from './decompose.ts';
import type { LevelConfig } from './levels.ts';
import type { Counts } from './moves.ts';
import { makeWorld, rollout } from './sim.ts';
import { track } from './tracker.ts';

export interface HandFeatures {
  rocket: number;
  bigJoker: number;
  smallJoker: number;
  twos: number;
  aces: number;
  bombs: number;
  /** 出完所需手數 */
  turns: number;
  /** 拆牌後仍落單、10 以下的單張數 */
  weakSingles: number;
  weakPairs: number;
}

export function handFeatures(c: Counts): HandFeatures {
  const d = decompose(c);
  const rocket = c[RBJ] && c[RRJ] ? 1 : 0;
  let bombs = 0;
  for (let r = 0; r <= R2; r++) if (c[r] === 4) bombs++;
  return {
    rocket,
    bigJoker: rocket ? 0 : c[RRJ]!,
    smallJoker: rocket ? 0 : c[RBJ]!,
    twos: c[R2]!,
    aces: c[RA]!,
    bombs,
    turns: d.turns,
    weakSingles: d.groups.filter((g) => g.type === 'single' && g.rank <= R10).length,
    weakPairs: d.groups.filter((g) => g.type === 'pair' && g.rank <= R10).length,
  };
}

/** 17 張（叫牌時）與 20 張（拿到底牌後）的迴歸係數。 */
export const BID_WEIGHTS: Record<'17' | '20', Record<keyof HandFeatures | 'bias', number>> = {
  '17': {
    bias: -0.301, rocket: 1.581, bigJoker: 1.151, smallJoker: 0.753, twos: 0.358, aces: 0.166, bombs: 0.357,
    turns: -0.129, weakSingles: -0.136, weakPairs: -0.108,
  },
  '20': {
    bias: 0.586, rocket: 2.373, bigJoker: 1.732, smallJoker: 1.216, twos: 0.465, aces: 0.236, bombs: 0.573,
    turns: -0.337, weakSingles: -0.402, weakPairs: -0.21,
  },
};

const logistic = (x: number): number => 1 / (1 + Math.exp(-x));

/** 由特徵估算「自己當地主」的勝率。 */
export function featureWinRate(c: Counts): number {
  const size = c.reduce((a, b) => a + b, 0);
  const w = BID_WEIGHTS[size > 17 ? '20' : '17'];
  const f = handFeatures(c);
  let x = w.bias;
  for (const k of Object.keys(f) as (keyof HandFeatures)[]) x += w[k] * f[k];
  return logistic(x);
}

/** 模擬勝率：抽樣未知牌，三家都用基礎策略打完。回傳 seat 所屬陣營的勝率。 */
export function simulatedWinRate(view: PlayerView, landlord: number, worlds: number, rng: Rng): number {
  const own = countRanks(view.hand);
  const t = track(view);
  let wins = 0;
  for (let i = 0; i < worlds; i++) {
    const pool: number[] = [];
    for (let r = 0; r < RANKS; r++) for (let k = 0; k < t.unseen[r]!; k++) pool.push(r);
    const hands: [Counts, Counts, Counts] = [
      new Array(RANKS).fill(0), new Array(RANKS).fill(0), new Array(RANKS).fill(0),
    ];
    hands[view.seat] = own.slice();
    if (view.landlord !== null) {
      for (let r = 0; r < RANKS; r++) {
        for (let k = 0; k < t.knownLandlord[r]!; k++) {
          hands[view.landlord]![r]!++;
          pool.splice(pool.indexOf(r), 1);
        }
      }
    }
    shuffle(pool, rng);
    const quota = [0, 1, 2].map((s) => {
      const target = s === landlord ? 20 : 17;
      return target - hands[s]!.reduce((a, b) => a + b, 0);
    });
    let k = 0;
    for (let s = 0; s < 3; s++) for (let q = 0; q < quota[s]!; q++) hands[s]![pool[k++]!]!++;
    const o = rollout(makeWorld(hands, landlord, landlord, null, landlord, 0));
    if (o.landlordWon === (view.seat === landlord)) wins++;
  }
  return wins / worlds;
}

export function estimateBid(view: PlayerView, cfg: LevelConfig, rng: Rng): number {
  const feature = featureWinRate(countRanks(view.hand));
  if (!cfg.bidWorlds) return Math.min(1, Math.max(0, feature + (rng() - 0.5) * cfg.noise * 0.06));
  const sim = simulatedWinRate(view, view.seat, cfg.bidWorlds, rng);
  return sim * 0.7 + feature * 0.3;
}

export const CALL_THRESHOLD = 0.46;
export const ROB_THRESHOLD = 0.54;

export function decideBid(view: PlayerView, cfg: LevelConfig, rng: Rng): boolean {
  const p = estimateBid(view, cfg, rng);
  if (view.phase === 'call') return p >= CALL_THRESHOLD;
  // 搶得越兇代表別人牌也不差，門檻逐次提高
  return p >= ROB_THRESHOLD + view.robs * 0.03;
}

export function decideDouble(view: PlayerView, cfg: LevelConfig, rng: Rng): DoubleChoice {
  const landlord = view.landlord!;
  const isLandlord = landlord === view.seat;
  let p: number;
  if (isLandlord) p = featureWinRate(countRanks(view.hand));
  else p = farmerFeatureRate(view.hand);
  if (cfg.bidWorlds) p = simulatedWinRate(view, landlord, cfg.bidWorlds, rng) * 0.75 + p * 0.25;
  else p += (rng() - 0.5) * cfg.noise * 0.05;
  if (p >= 0.8) return 4;
  if (p >= 0.63) return 2;
  return 1;
}

/** 農民沒有先手與底牌，用同一組特徵壓低評估。 */
function farmerFeatureRate(hand: readonly Card[]): number {
  return Math.min(0.9, 0.3 + featureWinRate(countRanks(hand)) * 0.6);
}
