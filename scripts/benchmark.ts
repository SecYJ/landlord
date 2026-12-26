/**
 * AI 強度壓測。
 *
 *   npm run benchmark                 賭神殿 AI vs 基礎貪心 Bot（含完整叫牌流程）
 *   npm run benchmark -- --deals 500  自訂副數
 *   npm run ladder                    四個難度互打，確認強度遞增
 *
 * 公平性：同一副牌打兩次，第一次 AI 當地主、第二次換 Baseline 當地主，地主座位輪流。
 * 門檻未過時以非零狀態碼結束。
 */
import { availableParallelism } from 'node:os';
import { isMainThread, parentPort, Worker, workerData } from 'node:worker_threads';
import type { LevelId } from '../src/ai/levels.ts';
import type { Seat } from '../src/core/game.ts';
import { greedyBot, levelBot, runForced, runFull, type Bot, type GameLog } from './headless.ts';

type Mode = 'forced' | 'full';
interface Job { a: string; b: string; mode: Mode; from: number; to: number; seed: number }
interface Tally {
  games: number; wins: number; lordGames: number; lordWins: number; farmGames: number; farmWins: number;
  illegal: number; timeouts: number; decisions: number; ms: number; maxMs: number; beans: number;
}
const zero = (): Tally => ({
  games: 0, wins: 0, lordGames: 0, lordWins: 0, farmGames: 0, farmWins: 0,
  illegal: 0, timeouts: 0, decisions: 0, ms: 0, maxMs: 0, beans: 0,
});
const botOf = (n: string): Bot => (n === 'baseline' ? greedyBot : levelBot(n as LevelId));

function record(t: Tally, log: GameLog, aSeats: readonly Seat[]): void {
  const g = log.state;
  t.games++;
  t.illegal += log.illegal;
  t.timeouts += log.timeouts;
  t.decisions += log.decisions;
  t.ms += log.totalMs;
  t.maxMs = Math.max(t.maxMs, log.maxMs);
  if (g.winner === null) return;
  const lordIsA = aSeats.includes(g.landlord!);
  const landlordWon = g.winner === g.landlord;
  const aWon = lordIsA === landlordWon;
  if (lordIsA) { t.lordGames++; if (aWon) t.lordWins++; } else { t.farmGames++; if (aWon) t.farmWins++; }
  if (aWon) t.wins++;
  for (const s of aSeats) t.beans += g.result!.deltas[s];
}

function work(job: Job): Tally {
  const t = zero();
  const A = botOf(job.a);
  const B = botOf(job.b);
  for (let i = job.from; i < job.to; i++) {
    const seat = (i % 3) as Seat;
    const others = ([0, 1, 2] as Seat[]).filter((s) => s !== seat);
    const solo = [B, B, B] as [Bot, Bot, Bot];
    solo[seat] = A;
    if (job.mode === 'forced') {
      const duo = [A, A, A] as [Bot, Bot, Bot];
      duo[seat] = B;
      record(t, runForced(job.seed + i, seat, solo), [seat]);
      record(t, runForced(job.seed + i, seat, duo), others);
    } else {
      // 完整流程：一位 A 對兩位 B，A 可能是地主，也可能與 B 同為農民
      record(t, runFull(job.seed + i, solo), [seat]);
    }
  }
  return t;
}

async function run(a: string, b: string, mode: Mode, deals: number, seed: number): Promise<Tally> {
  const n = Math.min(deals, Math.max(1, availableParallelism() - 2));
  const parts = await Promise.all(Array.from({ length: n }, (_, i) => new Promise<Tally>((resolve, reject) => {
    const job: Job = { a, b, mode, seed, from: Math.floor((deals * i) / n), to: Math.floor((deals * (i + 1)) / n) };
    const w = new Worker(new URL(import.meta.url), { workerData: job });
    w.once('message', resolve);
    w.once('error', reject);
  })));
  const sum = zero();
  for (const p of parts) {
    for (const k of Object.keys(sum) as (keyof Tally)[]) sum[k] = k === 'maxMs' ? Math.max(sum[k], p[k]) : sum[k] + p[k];
  }
  return sum;
}

const pct = (a: number, b: number): string => (b ? `${((a / b) * 100).toFixed(1)}%` : '—');

function report(title: string, t: Tally): void {
  const p = t.wins / t.games;
  const ci = 1.96 * Math.sqrt((p * (1 - p)) / t.games) * 100;
  console.log(`\n■ ${title}`);
  console.log(`  勝率 ${pct(t.wins, t.games)} ±${ci.toFixed(1)}（${t.wins}/${t.games} 局）｜當地主 ${pct(t.lordWins, t.lordGames)}（${t.lordGames} 局）｜當農民 ${pct(t.farmWins, t.farmGames)}（${t.farmGames} 局）`);
  console.log(`  非法出牌 ${t.illegal}｜死循環/超時 ${t.timeouts}｜決策 ${t.decisions} 次，平均 ${(t.ms / t.decisions).toFixed(1)} ms，最慢 ${t.maxMs.toFixed(0)} ms`);
}

if (!isMainThread) {
  parentPort!.postMessage(work(workerData as Job));
} else {
  const args = process.argv.slice(2);
  const opt = (name: string, fallback: number): number => {
    const i = args.indexOf(`--${name}`);
    return i >= 0 ? Number(args[i + 1]) : fallback;
  };
  const seed = opt('seed', 20260);
  const t0 = performance.now();
  let failed = false;
  const check = (ok: boolean, text: string): void => {
    console.log(`  ${ok ? '✔' : '✘'} ${text}`);
    if (!ok) failed = true;
  };

  if (args.includes('--ladder')) {
    const deals = opt('deals', 300);
    const order: LevelId[] = ['novice', 'adept', 'master', 'legend'];
    let last = 0;
    for (const l of order) {
      const t = await run(l, 'baseline', 'forced', deals, seed);
      report(`${l} vs baseline`, t);
      check(t.illegal + t.timeouts === 0, '零非法、零超時');
      check(t.wins / t.games > last - 0.02, '強度不低於前一級（容許 2% 抽樣誤差）');
      last = t.wins / t.games;
    }
    for (let i = 1; i < order.length; i++) {
      const t = await run(order[i]!, order[i - 1]!, 'forced', deals, seed + 9000);
      report(`${order[i]} vs ${order[i - 1]}（直接對打）`, t);
      check(t.wins / t.games > 0.5, '高一級勝率過半');
    }
  } else {
    const deals = opt('deals', 200);
    const f = await run('legend', 'baseline', 'forced', deals, seed);
    report(`賭神殿 AI vs 基礎貪心 Bot：${deals} 副牌 × 換邊 = ${f.games} 局`, f);
    check(f.games >= 200, '至少 200 局');
    check(f.illegal === 0, '0 次非法出牌');
    check(f.timeouts === 0, '0 次死循環/超時');
    check(f.wins / f.games > 0.65, '勝率 > 65%');

    const full = await run('legend', 'baseline', 'full', deals, seed + 50000);
    report(`完整流程（叫/搶 → 加倍 → 出牌）：1 位 AI 對 2 位 Baseline，${full.games} 局`, full);
    console.log(`  AI 平均每局收益 ${(full.beans / full.games).toFixed(2)} 倍底分`);
    check(full.illegal + full.timeouts === 0, '完整流程零非法、零超時');
    check(full.beans > 0, '長期收益為正');
  }
  console.log(`\n${failed ? '✘ 未達標' : '✔ 全部達標'}（耗時 ${((performance.now() - t0) / 1000).toFixed(0)} 秒）`);
  process.exit(failed ? 1 : 0);
}
