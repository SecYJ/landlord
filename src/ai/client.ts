/** 主執行緒端：把決策丟給 Web Worker，介面不卡頓；Worker 不可用時就地計算。 */
import type { Card } from '../core/cards.ts';
import type { PlayerView } from '../core/game.ts';
import { randomSeed } from '../core/rng.ts';
import type { DoubleChoice } from '../core/settle.ts';
import type { Decision } from './engine.ts';
import type { LevelId } from './levels.ts';
import { answer, type AiAnswer, type AiRequest, type AiResponse } from './protocol.ts';
import AiWorker from './worker.ts?worker&inline';

const HANG_MS = 8000;

class AiClient {
  private worker: Worker | null = null;
  private failed = false;
  private seq = 0;
  private waiting = new Map<number, (r: AiResponse | null) => void>();

  private ensure(): Worker | null {
    if (this.worker || this.failed) return this.worker;
    try {
      this.worker = new AiWorker();
      this.worker.onmessage = (e: MessageEvent<AiResponse>) => this.settle(e.data.id, e.data);
      this.worker.onerror = (e) => {
        e.preventDefault();
        this.drop();
      };
    } catch {
      this.failed = true;
    }
    return this.worker;
  }

  private settle(id: number, r: AiResponse | null): void {
    this.waiting.get(id)?.(r);
    this.waiting.delete(id);
  }

  private drop(): void {
    this.worker?.terminate();
    this.worker = null;
    this.failed = true;
    for (const id of [...this.waiting.keys()]) this.settle(id, null);
  }

  private async ask(kind: AiRequest['kind'], view: PlayerView, level: LevelId): Promise<AiAnswer> {
    const req: AiRequest = { id: ++this.seq, kind, view, level, seed: randomSeed() };
    const w = this.ensure();
    if (w) {
      const res = await new Promise<AiResponse | null>((resolve) => {
        this.waiting.set(req.id, resolve);
        w.postMessage(req);
        setTimeout(() => this.waiting.has(req.id) && this.drop(), HANG_MS);
      });
      if (res?.answer !== undefined) return res.answer;
    }
    return answer(req);
  }

  bid(view: PlayerView, level: LevelId): Promise<boolean> {
    return this.ask('bid', view, level) as Promise<boolean>;
  }
  double(view: PlayerView, level: LevelId): Promise<DoubleChoice> {
    return this.ask('double', view, level) as Promise<DoubleChoice>;
  }
  async play(view: PlayerView, level: LevelId): Promise<Card[]> {
    return ((await this.ask('play', view, level)) as Decision).cards;
  }
}

export const ai = new AiClient();
