/**
 * 牌的基礎表示。
 *
 * Card 是 0..53 的整數：0..51 為普通牌（rank = id >> 2, suit = id & 3），52 小王、53 大王。
 * RankIndex 是 0..14：3,4,5,6,7,8,9,10,J,Q,K,A,2,小王,大王 — 數字越大牌越大。
 */
export type Card = number;
export type RankIndex = number;

export const DECK_SIZE = 54;
export const RANKS = 15;

export const R3 = 0;
export const R10 = 7;
export const RJ = 8;
export const RQ = 9;
export const RK = 10;
export const RA = 11;
export const R2 = 12;
export const RBJ = 13; // 小王
export const RRJ = 14; // 大王

export const SMALL_JOKER: Card = 52;
export const BIG_JOKER: Card = 53;

export const RANK_LABELS = [
  '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K', 'A', '2', '小王', '大王',
] as const;

/** 0 方塊 1 梅花 2 紅心 3 黑桃 */
export const SUIT_NAMES = ['diamond', 'club', 'heart', 'spade'] as const;
export const SUIT_SYMBOLS = ['♦', '♣', '♥', '♠'] as const;

export function rankOf(card: Card): RankIndex {
  return card < 52 ? card >> 2 : card === SMALL_JOKER ? RBJ : RRJ;
}

export function suitOf(card: Card): number {
  return card < 52 ? card & 3 : -1;
}

export function isRed(card: Card): boolean {
  if (card === BIG_JOKER) return true;
  if (card === SMALL_JOKER) return false;
  const s = card & 3;
  return s === 0 || s === 2;
}

export function cardLabel(card: Card): string {
  const r = rankOf(card);
  return card < 52 ? `${SUIT_SYMBOLS[card & 3]}${RANK_LABELS[r]}` : RANK_LABELS[r]!;
}

export function fullDeck(): Card[] {
  return Array.from({ length: DECK_SIZE }, (_, i) => i);
}

/** 由大到小排序（手牌顯示順序），同點數依花色。 */
export function sortDesc(cards: readonly Card[]): Card[] {
  return [...cards].sort((a, b) => rankOf(b) - rankOf(a) || b - a);
}

/** 牌張 → 15 格點數計數。 */
export function countRanks(cards: readonly Card[]): number[] {
  const c = new Array<number>(RANKS).fill(0);
  for (const card of cards) c[rankOf(card)]!++;
  return c;
}

/** 從手牌中依點數需求挑出實體牌；不足時丟出錯誤。 */
export function pickCards(hand: readonly Card[], ranks: readonly RankIndex[]): Card[] {
  const pool = [...hand].sort((a, b) => a - b);
  const out: Card[] = [];
  for (const r of ranks) {
    const i = pool.findIndex((c) => rankOf(c) === r);
    if (i < 0) throw new Error(`手牌缺少 ${RANK_LABELS[r]}`);
    out.push(pool[i]!);
    pool.splice(i, 1);
  }
  return out;
}

/** 測試與除錯用：parse('3 4 5 10 J BJ RJ')，自動分配花色。 */
export function parseCards(text: string): Card[] {
  const used = new Array<number>(RANKS).fill(0);
  return text
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .map((tok) => {
      const t = tok.toUpperCase();
      if (t === 'BJ') return SMALL_JOKER;
      if (t === 'RJ') return BIG_JOKER;
      const r = (RANK_LABELS as readonly string[]).indexOf(t);
      if (r < 0 || r > R2) throw new Error(`無法解析牌張: ${tok}`);
      const s = used[r]!++;
      if (s > 3) throw new Error(`${tok} 超過四張`);
      return r * 4 + s;
    });
}
