import { describe, expect, it } from 'vitest';
import { fullDeck, parseCards, sortDesc, type Card } from '../src/core/cards.ts';
import {
  applyBid, applyDouble, applyPlay, deal, finish, forceLandlord, IllegalMoveError, liveMultiplier, viewFor,
  type GameState, type Seat,
} from '../src/core/game.ts';
import { mulberry32 } from '../src/core/rng.ts';
import { settle, type SettleInput } from '../src/core/settle.ts';

/** 直接擺牌開打，座位 0 為地主。 */
function setup(h0: string, h1: string, h2: string): GameState {
  const g = deal(mulberry32(1), 10, 0);
  forceLandlord(g, 0);
  g.hands = [h0, h1, h2].map((t) => sortDesc(parseCards(t))) as [Card[], Card[], Card[]];
  return g;
}
const from = (g: GameState, seat: Seat, text: string): Card[] => {
  const pool = [...g.hands[seat]];
  return parseCards(text).map((c) => {
    const i = pool.findIndex((p) => (c >= 52 || p >= 52 ? p === c : p >> 2 === c >> 2));
    return pool.splice(i, 1)[0]!;
  });
};
const put = (g: GameState, seat: Seat, text: string): void => void applyPlay(g, seat, text ? from(g, seat, text) : []);

describe('發牌', () => {
  it('17/17/17 + 3 張底牌，54 張不重不漏', () => {
    const g = deal(mulberry32(42));
    expect(g.hands.map((h) => h.length)).toEqual([17, 17, 17]);
    expect(g.bottom).toHaveLength(3);
    expect([...g.hands.flat(), ...g.bottom].sort((a, b) => a - b)).toEqual(fullDeck());
  });
  it('同種子可重現', () => expect(deal(mulberry32(9))).toEqual(deal(mulberry32(9))));
});

describe('叫地主 / 搶地主', () => {
  const start = (): GameState => deal(mulberry32(3), 1, 0);
  it('一人叫、其他不搶 → 倍數不變', () => {
    const g = start();
    applyBid(g, 0, true); applyBid(g, 1, false); applyBid(g, 2, false);
    expect(g).toMatchObject({ phase: 'double', landlord: 0, robs: 0 });
    expect(g.hands[0]).toHaveLength(20);
  });
  it('每次搶 ×2，原叫者可反搶，最後搶的人當地主', () => {
    const g = start();
    applyBid(g, 0, true); applyBid(g, 1, true); applyBid(g, 2, true);
    expect(g.turn).toBe(0);
    applyBid(g, 0, true);
    expect(g).toMatchObject({ phase: 'double', landlord: 0, robs: 3 });
    expect(liveMultiplier(g, 1)).toBe(8);
  });
  it('原叫者放棄反搶 → 最後搶的人當地主', () => {
    const g = start();
    applyBid(g, 0, true); applyBid(g, 1, true); applyBid(g, 2, false); applyBid(g, 0, false);
    expect(g).toMatchObject({ landlord: 1, robs: 1 });
  });
  it('不叫的人失去搶的資格', () => {
    const g = start();
    applyBid(g, 0, false); applyBid(g, 1, true);
    expect(g.turn).toBe(2);
    applyBid(g, 2, true);
    expect(g.turn).toBe(1); // 跳過座位 0
  });
  it('最後一家才叫 → 直接當地主', () => {
    const g = start();
    applyBid(g, 0, false); applyBid(g, 1, false); applyBid(g, 2, true);
    expect(g).toMatchObject({ phase: 'double', landlord: 2 });
  });
  it('三家都不叫 → 流局', () => {
    const g = start();
    applyBid(g, 0, false); applyBid(g, 1, false); applyBid(g, 2, false);
    expect(g.phase).toBe('redeal');
  });
  it('沒輪到不能叫', () => expect(() => applyBid(start(), 1, true)).toThrow(IllegalMoveError));
});

describe('加倍', () => {
  it('三家都選完才開打，地主先手', () => {
    const g = deal(mulberry32(3), 1, 1);
    forceLandlord(g, 1, true);
    applyDouble(g, 0, 2); applyDouble(g, 1, 4);
    expect(g.phase).toBe('double');
    expect(() => applyDouble(g, 0, 2)).toThrow(IllegalMoveError);
    applyDouble(g, 2, 1);
    expect(g).toMatchObject({ phase: 'play', turn: 1 });
    expect(liveMultiplier(g, 0)).toBe(8);
    expect(liveMultiplier(g, 2)).toBe(4);
    expect(liveMultiplier(g, 1)).toBe(12);
  });
});

describe('出牌流程', () => {
  it('首家不能不出、兩家不要後牌權回到原出牌者', () => {
    const g = setup('5 9', '6 7', '3 4');
    expect(() => put(g, 0, '')).toThrow('不能不出');
    put(g, 0, '5'); put(g, 1, ''); put(g, 2, '');
    expect(g.turn).toBe(0);
    expect(g.last).toBeNull();
    put(g, 0, '9');
    expect(g).toMatchObject({ phase: 'over', winner: 0 });
  });
  it('攔截：壓不過、牌型不合、沒有的牌、沒輪到', () => {
    const g = setup('7 7 9', '6 8 K K', '3 4 5');
    put(g, 0, '7');
    expect(() => put(g, 1, '6')).toThrow('壓不過');
    expect(() => put(g, 1, 'K K')).toThrow('壓不過');
    expect(() => applyPlay(g, 1, [53])).toThrow('沒有的牌');
    expect(() => put(g, 2, '')).toThrow('還沒輪到');
    put(g, 1, '8');
    expect(g.hands[1]).toHaveLength(3);
  });
  it('攔截首出的非法牌型', () => {
    const g = setup('10 J Q K A 2 3 3 3 4 5', '6', '7');
    expect(() => put(g, 0, '10 J Q K A 2')).toThrow('不是合法牌型');
    expect(() => put(g, 0, '3 3 3 4 5')).toThrow('不是合法牌型');
  });
  it('炸彈與王炸計數', () => {
    const g = setup('3 9 9 9 9 5', '4 4 4 4 6', 'BJ RJ 7');
    put(g, 0, '3'); put(g, 1, '4 4 4 4'); put(g, 2, 'BJ RJ'); put(g, 0, ''); put(g, 1, '');
    expect(g).toMatchObject({ bombs: 1, rockets: 1, turn: 2 });
  });
  it('AI 視角看不到別人的手牌與未亮的底牌', () => {
    const g = deal(mulberry32(5), 1, 0);
    const v = viewFor(g, 1);
    expect(v.bottom).toEqual([]);
    expect(Object.keys(v)).not.toContain('hands');
    const text = JSON.stringify({ ...v, hand: [] });
    expect(text).not.toContain(JSON.stringify(g.hands[0]).slice(1, 12));
  });
});

describe('結算', () => {
  const base: SettleInput = {
    landlord: 0, winner: 0, baseScore: 10, robs: 0, bombs: 0, rockets: 0, doubles: [1, 1, 1], playsBySeat: [5, 3, 2],
  };
  it('普通地主勝 / 農民勝', () => {
    expect(settle(base).deltas).toEqual([20, -10, -10]);
    expect(settle({ ...base, winner: 2 }).deltas).toEqual([-20, 10, 10]);
  });
  it('春天：兩位農民一手未出 ×2', () => {
    const r = settle({ ...base, playsBySeat: [6, 0, 0] });
    expect(r).toMatchObject({ spring: true, antiSpring: false, commonMultiplier: 2, deltas: [40, -20, -20] });
  });
  it('只要有一位農民出過牌就不是春天', () => {
    expect(settle({ ...base, playsBySeat: [6, 1, 0] }).spring).toBe(false);
  });
  it('反春天：地主只出過一手 ×2', () => {
    const r = settle({ ...base, winner: 1, playsBySeat: [1, 6, 2] });
    expect(r).toMatchObject({ spring: false, antiSpring: true, deltas: [-40, 20, 20] });
    expect(settle({ ...base, winner: 1, playsBySeat: [2, 6, 2] }).antiSpring).toBe(false);
  });
  it('搶、炸彈、王炸、春天疊乘', () => {
    const r = settle({ ...base, robs: 2, bombs: 1, rockets: 1, playsBySeat: [6, 0, 0] });
    expect(r.commonMultiplier).toBe(4 * 2 * 2 * 2);
  });
  it('加倍按地主與各農民分別計算', () => {
    const r = settle({ ...base, doubles: [2, 4, 1] });
    expect(r.seatMultiplier).toEqual([10, 8, 2]);
    expect(r.deltas).toEqual([100, -80, -20]);
  });
  it('豆子不足時封頂，且總和永遠為零', () => {
    const a = settle({ ...base, robs: 3, balances: [1000, 30, 500] });
    expect(a).toMatchObject({ capped: true, deltas: [110, -30, -80] });
    const b = settle({ ...base, winner: 1, robs: 3, doubles: [1, 2, 1], balances: [100, 0, 0] });
    expect(b.capped).toBe(true);
    expect(b.deltas[0]).toBe(-100);
    expect(b.deltas.reduce((x, y) => x + y)).toBe(0);
  });
  it('從實際牌局走到春天', () => {
    const g = setup('5 5 9', '3 4', '6 7');
    put(g, 0, '5 5'); put(g, 1, ''); put(g, 2, ''); put(g, 0, '9');
    expect(finish(g)).toMatchObject({ spring: true, deltas: [40, -20, -20] });
  });
  it('從實際牌局走到反春天', () => {
    const g = setup('5 5 3', '8 9 9', '6 7');
    put(g, 0, '3'); put(g, 1, '8'); put(g, 2, ''); put(g, 0, ''); put(g, 1, '9 9');
    expect(finish(g)).toMatchObject({ antiSpring: true, landlordWon: false, deltas: [-40, 20, 20] });
  });
});
