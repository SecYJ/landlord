/**
 * 叫牌係數校正：隨機發牌 → 三家用基礎策略打完 → 以手牌特徵對「地主是否獲勝」做羅吉斯迴歸。
 * 執行：node scripts/calibrate-bidding.ts [局數]，把輸出貼回 src/ai/bidding.ts 的 BID_WEIGHTS。
 */
import { handFeatures, type HandFeatures } from '../src/ai/bidding.ts';
import { makeWorld, rollout } from '../src/ai/sim.ts';
import { countRanks, fullDeck } from '../src/core/cards.ts';
import { mulberry32, shuffle } from '../src/core/rng.ts';

const N = Number(process.argv[2] ?? 30000);
const rng = mulberry32(20260101);
const KEYS: (keyof HandFeatures)[] = [
  'rocket', 'bigJoker', 'smallJoker', 'twos', 'aces', 'bombs', 'turns', 'weakSingles', 'weakPairs',
];
type Row = { x: number[]; y: number };
const data: Record<'17' | '20', Row[]> = { '17': [], '20': [] };
let wins = 0;
for (let i = 0; i < N; i++) {
  const d = shuffle(fullDeck(), rng);
  const before = countRanks(d.slice(0, 17));
  const after = countRanks([...d.slice(0, 17), ...d.slice(51)]);
  const o = rollout(makeWorld([after, countRanks(d.slice(17, 34)), countRanks(d.slice(34, 51))], 0, 0, null, 0, 0));
  const y = o.landlordWon ? 1 : 0;
  wins += y;
  for (const [k, c] of [['17', before], ['20', after]] as const) {
    const f = handFeatures(c);
    data[k].push({ x: [1, ...KEYS.map((q) => f[q])], y });
  }
}
console.log(`隨機手牌地主勝率 ${((wins / N) * 100).toFixed(1)}%（${N} 局）`);

for (const k of ['17', '20'] as const) {
  const rows = data[k];
  const w = new Array<number>(KEYS.length + 1).fill(0);
  // 牛頓法（IRLS）
  for (let it = 0; it < 12; it++) {
    const m = w.length;
    const H = Array.from({ length: m }, () => new Array<number>(m).fill(0));
    const g = new Array<number>(m).fill(0);
    for (const { x, y } of rows) {
      const p = 1 / (1 + Math.exp(-x.reduce((s, v, j) => s + v * w[j]!, 0)));
      const q = p * (1 - p);
      for (let a = 0; a < m; a++) {
        g[a]! += (y - p) * x[a]!;
        for (let b = 0; b < m; b++) H[a]![b]! += q * x[a]! * x[b]!;
      }
    }
    for (let a = 0; a < m; a++) H[a]![a]! += 1e-3;
    const step = solveLinear(H, g);
    for (let a = 0; a < m; a++) w[a]! += step[a]!;
  }
  const buckets = Array.from({ length: 10 }, () => ({ n: 0, y: 0 }));
  let right = 0;
  for (const { x, y } of rows) {
    const p = 1 / (1 + Math.exp(-x.reduce((s, v, j) => s + v * w[j]!, 0)));
    const b = buckets[Math.min(9, Math.floor(p * 10))]!;
    b.n++;
    b.y += y;
    if (p >= 0.5 === (y === 1)) right++;
  }
  console.log(`\n'${k}': { bias: ${w[0]!.toFixed(3)}, ${KEYS.map((q, j) => `${q}: ${w[j + 1]!.toFixed(3)}`).join(', ')} },`);
  console.log(`預測準確率 ${((right / N) * 100).toFixed(1)}%；預測區間 → 實際勝率：`,
    buckets.map((b, i) => (b.n ? `${i * 10}%:${((b.y / b.n) * 100).toFixed(0)}(${b.n})` : '')).filter(Boolean).join(' '));
}

function solveLinear(A: number[][], b: number[]): number[] {
  const n = b.length;
  const M = A.map((r, i) => [...r, b[i]!]);
  for (let i = 0; i < n; i++) {
    let p = i;
    for (let r = i + 1; r < n; r++) if (Math.abs(M[r]![i]!) > Math.abs(M[p]![i]!)) p = r;
    [M[i], M[p]] = [M[p]!, M[i]!];
    for (let r = 0; r < n; r++) {
      if (r === i) continue;
      const f = M[r]![i]! / M[i]![i]!;
      for (let c = i; c <= n; c++) M[r]![c]! -= f * M[i]![c]!;
    }
  }
  return M.map((r, i) => r[n]! / r[i]!);
}
