import { DECK_SIZE, fullDeck, sortDesc, type Card } from './cards.ts';
import { validatePlay, type Pattern } from './patterns.ts';
import { randInt, shuffle, type Rng } from './rng.ts';
import { settle, type DoubleChoice, type SettleResult } from './settle.ts';

export type Seat = 0 | 1 | 2;
export const SEATS: readonly Seat[] = [0, 1, 2];
export const nextSeat = (s: Seat): Seat => ((s + 1) % 3) as Seat;
export const prevSeat = (s: Seat): Seat => ((s + 2) % 3) as Seat;

export type Phase = 'call' | 'rob' | 'double' | 'play' | 'over' | 'redeal';

export interface BidEvent {
  seat: Seat;
  kind: 'call' | 'nocall' | 'rob' | 'norob';
}

export interface PlayEvent {
  seat: Seat;
  /** 空陣列代表「不要」 */
  cards: Card[];
  pattern: Pattern | null;
}

export interface GameState {
  phase: Phase;
  baseScore: number;
  hands: [Card[], Card[], Card[]];
  bottom: Card[];
  starter: Seat;
  turn: Seat;
  landlord: Seat | null;
  bids: BidEvent[];
  robs: number;
  doubles: [DoubleChoice | 0, DoubleChoice | 0, DoubleChoice | 0]; // 0 = 尚未選擇
  history: PlayEvent[];
  /** 目前牌桌上最後一手有效牌 */
  last: PlayEvent | null;
  passes: number;
  bombs: number;
  rockets: number;
  winner: Seat | null;
  result: SettleResult | null;
}

/** 對外公開資訊 + 自己的手牌。AI 只拿得到這個，拿不到別人的牌。 */
export interface PlayerView {
  seat: Seat;
  phase: Phase;
  hand: Card[];
  counts: [number, number, number];
  landlord: Seat | null;
  /** 地主確定前為空 */
  bottom: Card[];
  bids: BidEvent[];
  robs: number;
  doubles: [DoubleChoice | 0, DoubleChoice | 0, DoubleChoice | 0];
  history: PlayEvent[];
  last: PlayEvent | null;
  bombs: number;
  rockets: number;
}

export class IllegalMoveError extends Error {}

export function deal(rng: Rng, baseScore = 1, starter?: Seat): GameState {
  return dealFromDeck(shuffle(fullDeck(), rng), baseScore, starter ?? (randInt(rng, 3) as Seat));
}

export function dealFromDeck(deck: readonly Card[], baseScore: number, starter: Seat): GameState {
  if (deck.length !== DECK_SIZE || new Set(deck).size !== DECK_SIZE) throw new Error('牌堆不完整');
  return {
    phase: 'call',
    baseScore,
    hands: [
      sortDesc(deck.slice(0, 17)),
      sortDesc(deck.slice(17, 34)),
      sortDesc(deck.slice(34, 51)),
    ],
    bottom: sortDesc(deck.slice(51)),
    starter,
    turn: starter,
    landlord: null,
    bids: [],
    robs: 0,
    doubles: [0, 0, 0],
    history: [],
    last: null,
    passes: 0,
    bombs: 0,
    rockets: 0,
    winner: null,
    result: null,
  };
}

/** 略過叫牌，直接指定地主（壓測與教學用）。 */
export function forceLandlord(g: GameState, seat: Seat, withDoubling = false): void {
  assignLandlord(g, seat);
  if (!withDoubling) {
    g.doubles = [1, 1, 1];
    g.phase = 'play';
  }
}

function assignLandlord(g: GameState, seat: Seat): void {
  g.landlord = seat;
  g.hands[seat] = sortDesc([...g.hands[seat], ...g.bottom]);
  g.phase = 'double';
  g.turn = seat;
}

/**
 * 叫/搶地主。
 * 叫：從 starter 起輪流，第一個叫的人成為候選地主；三家都不叫則流局重發。
 * 搶：候選人之後、尚未放棄過叫牌的玩家各有一次搶的機會；若有人搶過，
 * 最初叫的人最後還有一次反搶機會。每次搶倍數 ×2，最後搶到的人當地主。
 */
export function applyBid(g: GameState, seat: Seat, yes: boolean): void {
  if (g.phase !== 'call' && g.phase !== 'rob') throw new IllegalMoveError('現在不是叫地主階段');
  if (g.turn !== seat) throw new IllegalMoveError('還沒輪到這個座位');
  if (g.phase === 'call') {
    g.bids.push({ seat, kind: yes ? 'call' : 'nocall' });
    if (yes) g.phase = 'rob';
    else if (g.bids.length === 3) {
      g.phase = 'redeal';
      return;
    }
  } else {
    g.bids.push({ seat, kind: yes ? 'rob' : 'norob' });
    if (yes) g.robs++;
  }
  const next = nextBidder(g);
  if (next === null) assignLandlord(g, currentCandidate(g));
  else g.turn = next;
}

function currentCandidate(g: GameState): Seat {
  for (let i = g.bids.length - 1; i >= 0; i--) {
    const b = g.bids[i]!;
    if (b.kind === 'rob' || b.kind === 'call') return b.seat;
  }
  throw new Error('沒有候選地主');
}

function nextBidder(g: GameState): Seat | null {
  if (g.phase === 'call') return nextSeat(g.bids[g.bids.length - 1]!.seat);
  const caller = g.bids.find((b) => b.kind === 'call')!.seat;
  const spoke = new Set(g.bids.map((b) => b.seat));
  // 其他還沒表態的人依序可以搶
  for (let s = nextSeat(caller); s !== caller; s = nextSeat(s)) if (!spoke.has(s)) return s;
  // 有人搶過，且叫地主的人還沒回應
  const callerAnswered = g.bids.some((b) => b.seat === caller && (b.kind === 'rob' || b.kind === 'norob'));
  if (g.robs > 0 && !callerAnswered) return caller;
  return null;
}

export function applyDouble(g: GameState, seat: Seat, choice: DoubleChoice): void {
  if (g.phase !== 'double') throw new IllegalMoveError('現在不是加倍階段');
  if (g.doubles[seat] !== 0) throw new IllegalMoveError('已經選擇過加倍');
  g.doubles[seat] = choice;
  if (g.doubles.every((d) => d !== 0)) {
    g.phase = 'play';
    g.turn = g.landlord!;
  }
}

/** 目前輪到的人需要壓過的牌；null 代表擁有牌權可自由出牌。 */
export function toBeat(g: Pick<GameState, 'last'>, seat: Seat): Pattern | null {
  return g.last && g.last.seat !== seat ? g.last.pattern : null;
}

export function applyPlay(g: GameState, seat: Seat, cards: readonly Card[]): PlayEvent {
  if (g.phase !== 'play') throw new IllegalMoveError('現在不是出牌階段');
  if (g.turn !== seat) throw new IllegalMoveError('還沒輪到這個座位');
  const prev = toBeat(g, seat);

  if (cards.length === 0) {
    if (!prev) throw new IllegalMoveError('擁有牌權時不能不出');
    const ev: PlayEvent = { seat, cards: [], pattern: null };
    g.history.push(ev);
    g.passes++;
    g.turn = nextSeat(seat);
    if (g.passes === 2) {
      g.last = null;
      g.passes = 0;
    }
    return ev;
  }

  const hand = g.hands[seat];
  const held = new Set(hand);
  if (!cards.every((c) => held.has(c))) throw new IllegalMoveError('出了手上沒有的牌');
  const pattern = validatePlay(cards, prev);
  if (!pattern) throw new IllegalMoveError(prev ? '壓不過上家的牌' : '不是合法牌型');

  const played = new Set(cards);
  g.hands[seat] = hand.filter((c) => !played.has(c));
  const ev: PlayEvent = { seat, cards: sortDesc(cards), pattern };
  g.history.push(ev);
  g.last = ev;
  g.passes = 0;
  if (pattern.type === 'bomb') g.bombs++;
  if (pattern.type === 'rocket') g.rockets++;
  if (g.hands[seat].length === 0) {
    g.winner = seat;
    g.phase = 'over';
  } else {
    g.turn = nextSeat(seat);
  }
  return ev;
}

export function playsBySeat(history: readonly PlayEvent[]): [number, number, number] {
  const n: [number, number, number] = [0, 0, 0];
  for (const h of history) if (h.cards.length) n[h.seat]++;
  return n;
}

export function finish(g: GameState, balances?: readonly [number, number, number]): SettleResult {
  if (g.phase !== 'over' || g.winner === null || g.landlord === null) throw new Error('牌局尚未結束');
  g.result = settle({
    landlord: g.landlord,
    winner: g.winner,
    baseScore: g.baseScore,
    robs: g.robs,
    bombs: g.bombs,
    rockets: g.rockets,
    doubles: g.doubles.map((d) => d || 1) as [DoubleChoice, DoubleChoice, DoubleChoice],
    playsBySeat: playsBySeat(g.history),
    balances,
  });
  return g.result;
}

/** 牌桌上目前的倍數（不含春天），seat 視角。 */
export function liveMultiplier(g: GameState, seat: Seat): number {
  const common = 2 ** (g.robs + g.bombs + g.rockets);
  if (g.landlord === null) return common;
  const d = g.doubles.map((x) => x || 1);
  if (seat !== g.landlord) return common * d[g.landlord]! * d[seat]!;
  return SEATS.reduce<number>((sum, f) => (f === seat ? sum : sum + common * d[seat]! * d[f]!), 0);
}

export function viewFor(g: GameState, seat: Seat): PlayerView {
  return {
    seat,
    phase: g.phase,
    hand: [...g.hands[seat]],
    counts: [g.hands[0].length, g.hands[1].length, g.hands[2].length],
    landlord: g.landlord,
    bottom: g.landlord === null ? [] : [...g.bottom],
    bids: g.bids.map((b) => ({ ...b })),
    robs: g.robs,
    doubles: [...g.doubles],
    history: g.history.map((h) => ({ ...h, cards: [...h.cards] })),
    last: g.last ? { ...g.last, cards: [...g.last.cards] } : null,
    bombs: g.bombs,
    rockets: g.rockets,
  };
}
