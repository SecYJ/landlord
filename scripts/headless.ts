/** 無介面對局：給壓測、天梯與校正腳本共用。 */
import { baselineBid, baselinePlay } from '../src/ai/baseline.ts';
import { decideBid, decideDouble, think } from '../src/ai/engine.ts';
import { LEVELS, type LevelConfig, type LevelId } from '../src/ai/levels.ts';
import {
  applyBid, applyDouble, applyPlay, deal, finish, forceLandlord, SEATS, viewFor,
  type GameState, type PlayerView, type Seat,
} from '../src/core/game.ts';
import { mulberry32, type Rng } from '../src/core/rng.ts';
import type { Card } from '../src/core/cards.ts';
import type { DoubleChoice } from '../src/core/settle.ts';

export interface Bot {
  name: string;
  bid(v: PlayerView, rng: Rng): boolean;
  double(v: PlayerView, rng: Rng): DoubleChoice;
  play(v: PlayerView, rng: Rng): Card[];
}

export const greedyBot: Bot = {
  name: 'baseline', bid: baselineBid, double: () => 1, play: baselinePlay,
};

export function levelBot(level: LevelId, override: Partial<LevelConfig> = {}): Bot {
  const cfg = { ...LEVELS[level], ...override };
  return {
    name: level,
    bid: (v, rng) => decideBid(v, level, rng),
    double: (v, rng) => decideDouble(v, level, rng),
    play: (v, rng) => think(v, cfg, { rng }).cards,
  };
}

export interface GameLog {
  state: GameState;
  illegal: number;
  timeouts: number;
  decisions: number;
  maxMs: number;
  totalMs: number;
}

export const MAX_TURNS = 400;
export const DECISION_TIMEOUT_MS = 10_000;

export function playOut(g: GameState, bots: readonly [Bot, Bot, Bot], rng: Rng): GameLog {
  const log: GameLog = { state: g, illegal: 0, timeouts: 0, decisions: 0, maxMs: 0, totalMs: 0 };
  let turns = 0;
  while (g.phase === 'play') {
    if (++turns > MAX_TURNS) {
      log.timeouts++;
      break;
    }
    const seat = g.turn;
    const t0 = performance.now();
    const cards = bots[seat].play(viewFor(g, seat), rng);
    const ms = performance.now() - t0;
    log.decisions++;
    log.totalMs += ms;
    if (ms > log.maxMs) log.maxMs = ms;
    if (ms > DECISION_TIMEOUT_MS) log.timeouts++;
    try {
      applyPlay(g, seat, cards);
    } catch {
      log.illegal++;
      break;
    }
  }
  if (g.phase === 'over') finish(g);
  return log;
}

/** 指定地主開打。 */
export function runForced(seed: number, landlord: Seat, bots: readonly [Bot, Bot, Bot]): GameLog {
  const g = deal(mulberry32(seed), 1, landlord);
  forceLandlord(g, landlord);
  return playOut(g, bots, mulberry32(seed ^ 0x5bd1e995));
}

/** 完整流程：叫/搶地主 → 加倍 → 出牌。流局自動重發。 */
export function runFull(seed: number, bots: readonly [Bot, Bot, Bot]): GameLog {
  const rng = mulberry32(seed ^ 0x5bd1e995);
  for (let attempt = 0; attempt < 200; attempt++) {
    const g = deal(mulberry32(seed + attempt * 7919), 1);
    while (g.phase === 'call' || g.phase === 'rob') {
      applyBid(g, g.turn, bots[g.turn].bid(viewFor(g, g.turn), rng));
    }
    if (g.phase === 'redeal') continue;
    for (const s of SEATS) applyDouble(g, s, bots[s].double(viewFor(g, s), rng));
    return playOut(g, bots, rng);
  }
  throw new Error('連續流局過多');
}
