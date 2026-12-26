/**
 * 記牌器：由公開資訊推算外面還剩什麼牌、對手可能握有什麼。
 * 遊戲畫面上的記牌器與 Bot 共用同一份邏輯。
 */
import { countRanks, RANKS, R2, RBJ, RRJ, RANK_LABELS } from '../core/cards.ts';
import type { PlayerView } from '../core/game.ts';
import type { Rng } from '../core/rng.ts';
import type { Counts } from './moves.ts';

export interface CardTracker {
  /** 另外兩家合計持有的牌 */
  unseen: Counts;
  /** 地主底牌中尚未打出、可確定仍在地主手上的牌 */
  knownLandlord: Counts;
  jokersOut: number;
  twosOut: number;
  /** 外面仍可能湊成炸彈的點數 */
  possibleBombs: number[];
  rocketPossible: boolean;
}

export function track(view: PlayerView): CardTracker {
  const unseen: Counts = new Array(RANKS).fill(4);
  unseen[RBJ] = 1;
  unseen[RRJ] = 1;
  const own = countRanks(view.hand);
  for (let r = 0; r < RANKS; r++) unseen[r]! -= own[r]!;
  for (const h of view.history) for (const c of countEntries(h.cards)) unseen[c[0]]! -= c[1];

  const knownLandlord: Counts = new Array(RANKS).fill(0);
  if (view.landlord !== null && view.landlord !== view.seat) {
    const played = new Set(view.history.filter((h) => h.seat === view.landlord).flatMap((h) => h.cards));
    for (const c of view.bottom) if (!played.has(c)) knownLandlord[countRanks([c]).indexOf(1)]!++;
  }

  const maxOther = Math.max(...view.counts.filter((_, s) => s !== view.seat));
  const possibleBombs: number[] = [];
  if (maxOther >= 4) for (let r = 0; r <= R2; r++) if (unseen[r] === 4) possibleBombs.push(r);
  return {
    unseen,
    knownLandlord,
    jokersOut: unseen[RBJ]! + unseen[RRJ]!,
    twosOut: unseen[R2]!,
    possibleBombs,
    rocketPossible: maxOther >= 2 && unseen[RBJ] === 1 && unseen[RRJ] === 1,
  };
}

function countEntries(cards: readonly number[]): [number, number][] {
  const c = countRanks(cards);
  const out: [number, number][] = [];
  for (let r = 0; r < RANKS; r++) if (c[r]) out.push([r, c[r]!]);
  return out;
}

/**
 * 低階 Bot 的「記性不好」：只記得大牌，10 以下的出牌有機率沒記到，
 * 於是會高估外面還有的小牌（永遠不會低估，因此不會產生矛盾的手牌）。
 */
export function blurUnseen(unseen: Counts, own: Counts, forget: number, rng: Rng): Counts {
  return unseen.map((n, r) => {
    const max = (r >= RBJ ? 1 : 4) - own[r]!;
    return r < 8 && n < max && rng() < forget ? max : n;
  });
}

export function describeUnseen(unseen: Counts): string {
  return unseen.map((n, r) => (n ? `${RANK_LABELS[r]}×${n}` : '')).filter(Boolean).join(' ');
}
