/** 結算：純函式，不碰狀態與儲存。 */
export type DoubleChoice = 1 | 2 | 4; // 不加倍 / 加倍 / 超級加倍

export interface SettleInput {
  landlord: number;
  winner: number; // 最先出完牌的座位
  baseScore: number;
  /** 搶地主次數，每次 ×2 */
  robs: number;
  /** 炸彈數（不含王炸） */
  bombs: number;
  rockets: number;
  doubles: readonly [DoubleChoice, DoubleChoice, DoubleChoice];
  /** 各座位實際出牌的手數（不含不要） */
  playsBySeat: readonly [number, number, number];
  /** 各座位目前的豆子，用來封頂；省略代表不封頂 */
  balances?: readonly [number, number, number];
}

export interface SettleResult {
  landlordWon: boolean;
  spring: boolean;
  antiSpring: boolean;
  /** 公共倍數 = 搶地主 × 炸彈 × 王炸 × 春天 */
  commonMultiplier: number;
  /** 各座位的個人總倍數（地主為兩位農民的合計） */
  seatMultiplier: [number, number, number];
  deltas: [number, number, number];
  /** 是否有人因豆子不足而被封頂 */
  capped: boolean;
}

export function settle(input: SettleInput): SettleResult {
  const { landlord, winner, baseScore, robs, bombs, rockets, doubles, playsBySeat, balances } = input;
  const landlordWon = winner === landlord;
  const farmers = [0, 1, 2].filter((s) => s !== landlord);
  // 春天：地主贏且兩位農民一手都沒出；反春天：農民贏且地主只出過第一手。
  const spring = landlordWon && farmers.every((s) => playsBySeat[s] === 0);
  const antiSpring = !landlordWon && playsBySeat[landlord] === 1;

  const commonMultiplier = 2 ** robs * 2 ** bombs * 2 ** rockets * (spring || antiSpring ? 2 : 1);

  const seatMultiplier: [number, number, number] = [0, 0, 0];
  const deltas: [number, number, number] = [0, 0, 0];
  let capped = false;

  const stakes = farmers.map((f) => commonMultiplier * doubles[landlord]! * doubles[f]!);
  farmers.forEach((f, i) => {
    seatMultiplier[f] = stakes[i]!;
    seatMultiplier[landlord]! += stakes[i]!;
  });

  let amounts = stakes.map((m) => m * baseScore);
  if (balances) {
    if (landlordWon) {
      amounts = amounts.map((a, i) => {
        const cap = Math.max(0, balances[farmers[i]!]!);
        if (a > cap) capped = true;
        return Math.min(a, cap);
      });
    } else {
      const cap = Math.max(0, balances[landlord]!);
      const total = amounts[0]! + amounts[1]!;
      if (total > cap) {
        capped = true;
        const first = Math.floor((cap * amounts[0]!) / total);
        amounts = [first, cap - first];
      }
    }
  }
  farmers.forEach((f, i) => {
    const a = amounts[i]!;
    deltas[f] = landlordWon ? 0 - a : a;
    deltas[landlord]! += landlordWon ? a : -a;
  });
  return { landlordWon, spring, antiSpring, commonMultiplier, seatMultiplier, deltas, capped };
}
