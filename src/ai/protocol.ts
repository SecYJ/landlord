import type { PlayerView } from '../core/game.ts';
import type { DoubleChoice } from '../core/settle.ts';
import { mulberry32 } from '../core/rng.ts';
import { decideBid, decideDouble, decidePlay, type Decision } from './engine.ts';
import type { LevelId } from './levels.ts';

export type AiRequest = { id: number; kind: 'bid' | 'double' | 'play'; view: PlayerView; level: LevelId; seed: number };
export type AiAnswer = boolean | DoubleChoice | Decision;
export type AiResponse = { id: number; answer?: AiAnswer; error?: string };

export function answer(req: AiRequest): AiAnswer {
  const rng = mulberry32(req.seed);
  if (req.kind === 'bid') return decideBid(req.view, req.level, rng);
  if (req.kind === 'double') return decideDouble(req.view, req.level, rng);
  return decidePlay(req.view, req.level, { rng, now: () => performance.now() });
}
