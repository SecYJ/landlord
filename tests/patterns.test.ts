import { describe, expect, it } from 'vitest';
import { countRanks, parseCards } from '../src/core/cards.ts';
import {
  beats, identify, interpret, PATTERN_TYPES, validatePlay, type Pattern, type PatternType,
} from '../src/core/patterns.ts';
import { allMoves } from '../src/ai/moves.ts';
import { mulberry32, randInt, shuffle } from '../src/core/rng.ts';
import { fullDeck } from '../src/core/cards.ts';

const id = (t: string): Pattern | null => identify(parseCards(t));
const play = (t: string, prev: string | null): Pattern | null =>
  validatePlay(parseCards(t), prev === null ? null : id(prev));

describe('14 種牌型識別', () => {
  const cases: [PatternType, string, { rank: number; len: number }][] = [
    ['single', '7', { rank: 4, len: 1 }],
    ['pair', 'K K', { rank: 10, len: 1 }],
    ['triple', '9 9 9', { rank: 6, len: 1 }],
    ['triple1', '5 5 5 K', { rank: 2, len: 1 }],
    ['triple2', '5 5 5 K K', { rank: 2, len: 1 }],
    ['straight', '3 4 5 6 7', { rank: 0, len: 5 }],
    ['pairs', '8 8 9 9 10 10', { rank: 5, len: 3 }],
    ['plane', '6 6 6 7 7 7', { rank: 3, len: 2 }],
    ['plane1', '6 6 6 7 7 7 3 K', { rank: 3, len: 2 }],
    ['plane2', '6 6 6 7 7 7 3 3 K K', { rank: 3, len: 2 }],
    ['four1', '4 4 4 4 7 9', { rank: 1, len: 1 }],
    ['four2', '4 4 4 4 7 7 9 9', { rank: 1, len: 1 }],
    ['bomb', 'J J J J', { rank: 8, len: 1 }],
    ['rocket', 'BJ RJ', { rank: 13, len: 1 }],
  ];

  it('案例涵蓋全部 14 種', () => {
    expect(PATTERN_TYPES).toHaveLength(14);
    expect(new Set(cases.map((c) => c[0]))).toEqual(new Set(PATTERN_TYPES));
  });
  it.each(cases)('%s ← %s', (type, text, want) => {
    expect(id(text)).toMatchObject({ type, ...want, size: text.split(' ').length });
  });
  it('出牌順序不影響識別', () => {
    expect(id('7 3 5 4 6')).toMatchObject({ type: 'straight', rank: 0, len: 5 });
    expect(id('K 7 6 7 3 6 6 7')).toMatchObject({ type: 'plane1', rank: 3 });
  });
  it('長牌型的邊界', () => {
    expect(id('3 4 5 6 7 8 9 10 J Q K A')).toMatchObject({ type: 'straight', len: 12 });
    expect(id('10 J Q K A')).toMatchObject({ type: 'straight', rank: 7 });
    expect(id('Q Q K K A A')).toMatchObject({ type: 'pairs', len: 3 });
    expect(id('K K K A A A')).toMatchObject({ type: 'plane', len: 2 });
    expect(id('3 3 3 4 4 4 5 5 5 6 6 6')).toMatchObject({ type: 'plane', len: 4 });
  });
  it('帶牌的特殊組合', () => {
    expect(id('3 3 3 RJ')).toMatchObject({ type: 'triple1' });
    expect(id('2 2 2 3 3')).toMatchObject({ type: 'triple2', rank: 12 });
    expect(id('4 4 4 4 9 9')).toMatchObject({ type: 'four1' }); // 一對當兩張單牌
    expect(id('3 3 3 4 4 4 8 8')).toMatchObject({ type: 'plane1' });
  });
  it('同一組牌的多重解讀', () => {
    const kinds = interpret(parseCards('3 3 3 4 4 4 5 5 5 6 6 6')).map((p) => `${p.type}/${p.rank}/${p.len}`);
    expect(kinds).toContain('plane/0/4');
    expect(kinds).toContain('plane1/1/3'); // 444555666 帶 333
    expect(kinds).toContain('plane1/0/3'); // 333444555 帶 666
  });
});

describe('非法出牌攔截', () => {
  it.each([
    ['2 不可進順子', '10 J Q K A 2'],
    ['2 不可進順子（低端）', '2 3 4 5 6'],
    ['王不可進順子', 'J Q K A BJ'],
    ['順子少於 5 張', '3 4 5 6'],
    ['順子斷張', '3 4 5 6 8'],
    ['2 不可進連對', 'K K A A 2 2'],
    ['連對少於 3 對', '3 3 4 4'],
    ['連對斷張', '3 3 4 4 6 6'],
    ['2 不可進飛機', 'A A A 2 2 2'],
    ['飛機不連續', '3 3 3 5 5 5'],
    ['三帶二不可帶兩張不同單牌', '3 3 3 4 5'],
    ['飛機帶對缺一張', '3 3 3 4 4 4 5 5 6'],
    ['飛機單對混帶', '3 3 3 4 4 4 5 6 6'],
    ['四帶一', '4 4 4 4 5'],
    ['四帶兩對中有一組不成對', '4 4 4 4 5 5 6 7'],
    ['四帶三', '4 4 4 4 5 5 5'],
    ['兩張不同牌', '3 4'],
    ['對子配王', 'BJ 2'],
    ['三張中有雜牌', '3 3 4'],
    ['四帶二不可帶走兩張王', '4 4 4 4 BJ RJ'],
    ['飛機不可帶走兩張王', '3 3 3 4 4 4 BJ RJ'],
    ['三帶二不可帶兩張王', '3 3 3 BJ RJ'],
    ['空牌', ''],
  ])('%s：%s', (_, text) => {
    expect(id(text)).toBeNull();
    expect(play(text, null)).toBeNull();
  });
  it('重複同一張實體牌', () => expect(validatePlay([0, 0], null)).toBeNull());
});

describe('大小比較', () => {
  it.each([
    ['單張', '8', '7'], ['2 大於 A', '2', 'A'], ['小王大於 2', 'BJ', '2'], ['大王大於小王', 'RJ', 'BJ'],
    ['對子', 'Q Q', 'J J'], ['三張', '2 2 2', 'A A A'],
    ['三帶一只比三張', '6 6 6 3', '5 5 5 RJ'], ['三帶二只比三張', '6 6 6 3 3', '5 5 5 A A'],
    ['順子', '4 5 6 7 8', '3 4 5 6 7'], ['連對', '4 4 5 5 6 6', '3 3 4 4 5 5'],
    ['飛機', '5 5 5 6 6 6', '3 3 3 4 4 4'],
    ['飛機帶單', '5 5 5 6 6 6 3 4', '3 3 3 4 4 4 K A'],
    ['飛機帶對', '5 5 5 6 6 6 3 3 4 4', '3 3 3 4 4 4 K K A A'],
    ['四帶二', '5 5 5 5 3 4', '4 4 4 4 K A'], ['四帶兩對', '5 5 5 5 3 3 6 6', '4 4 4 4 K K A A'],
  ])('%s：%s > %s', (_, hi, lo) => {
    expect(play(hi, lo)).not.toBeNull();
    expect(play(lo, hi)).toBeNull();
  });
  it('同點數不能壓', () => {
    expect(beats(id('7')!, id('7')!)).toBe(false);
    expect(beats(id('7 7')!, id('7 7')!)).toBe(false);
  });
  it('不同牌型或長度不能互壓', () => {
    expect(play('K K', '3')).toBeNull();
    expect(play('4 5 6 7 8 9', '3 4 5 6 7')).toBeNull();
    expect(play('6 6 6 3 3', '5 5 5 3')).toBeNull();
    expect(play('5 5 5 5 3 4', '7')).toBeNull(); // 四帶二不是炸彈
    expect(play('5 5 5 5 3 4', '3 4 5 6 7 8')).toBeNull();
  });
  it('多重解讀時挑能壓過的那個', () => {
    // 上家三連飛機帶單 333444555+7 8 9；444555666+333 可壓
    const prev = '3 3 3 4 4 4 5 5 5 7 8 9';
    const got = validatePlay(parseCards('4 4 4 5 5 5 6 6 6 3 3 3'), id(prev));
    expect(got).toMatchObject({ type: 'plane1', rank: 1, len: 3 });
  });
});

describe('炸彈與王炸壓制', () => {
  const samples = [
    '2', '2 2', 'A A A', 'A A A 3', 'A A A 3 3', '10 J Q K A', 'Q Q K K A A', 'K K K A A A',
    'K K K A A A 3 4', 'K K K A A A 3 3 4 4', 'A A A A 3 4', 'A A A A 3 3 4 4',
  ];
  it.each(samples)('最小炸彈壓過 %s', (s) => {
    if (!s.startsWith('3 3 3 3')) expect(play('3 3 3 3', s)).toMatchObject({ type: 'bomb' });
    expect(beats(id(s)!, id('3 3 3 3')!)).toBe(false);
  });
  it('炸彈比大小', () => {
    expect(play('4 4 4 4', '3 3 3 3')).not.toBeNull();
    expect(play('3 3 3 3', '4 4 4 4')).toBeNull();
    expect(play('2 2 2 2', 'A A A A')).not.toBeNull();
  });
  it.each([...samples, '2 2 2 2'])('王炸壓過 %s', (s) => {
    expect(play('BJ RJ', s)).toMatchObject({ type: 'rocket' });
    expect(beats(id(s)!, id('BJ RJ')!)).toBe(false);
  });
});

describe('走法生成與規則驗證一致', () => {
  it('小手牌：生成結果 = 暴力枚舉所有子集', () => {
    const rng = mulberry32(7);
    for (let t = 0; t < 60; t++) {
      // 偏向集中點數，讓飛機/炸彈/四帶二常常出現
      const deck = shuffle(fullDeck().filter((c) => c >> 2 < 4 || c >= 52 || rng() < 0.12), rng);
      const hand = deck.slice(0, 11);
      const prev = t % 2 ? identify(randomMove(hand.length, rng)) : null;
      const brute = new Set<string>();
      for (let mask = 1; mask < 1 << hand.length; mask++) {
        const cards = hand.filter((_, i) => mask & (1 << i));
        const ok = prev ? interpret(cards).some((q) => beats(q, prev)) : identify(cards) !== null;
        if (ok) brute.add(countRanks(cards).join(''));
      }
      const gen = new Set(allMoves(countRanks(hand), prev).map((m) => {
        const c = new Array(15).fill(0);
        for (const r of m.ranks) c[r]++;
        return c.join('');
      }));
      expect([...gen].sort()).toEqual([...brute].sort());
    }
  });
  function randomMove(n: number, rng: () => number): number[] {
    const pool = ['4', '3 3', '3 3 3 5', '3 3 3 6 6', '3 4 5 6 7', '3 3 4 4 5 5', '3 3 3 4 4 4', '3 3 3 4 4 4 7 8', '3 3 3 3 5 6', '4 4 4 4'];
    return parseCards(pool[randInt(rng, pool.length)]!).slice(0, n);
  }
});
