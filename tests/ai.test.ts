import { describe, expect, it } from 'vitest';
import { featureWinRate, decideBid } from '../src/ai/bidding.ts';
import { decompose } from '../src/ai/decompose.ts';
import { findSureWin, NodeBudget, solve } from '../src/ai/endgame.ts';
import { decidePlay, hints } from '../src/ai/engine.ts';
import { LEVELS } from '../src/ai/levels.ts';
import { minus, total } from '../src/ai/moves.ts';
import { policyMove, roleOf, unbeatable } from '../src/ai/policy.ts';
import { makeWorld } from '../src/ai/sim.ts';
import { track } from '../src/ai/tracker.ts';
import { countRanks, fullDeck, parseCards, rankOf, sortDesc } from '../src/core/cards.ts';
import {
  applyPlay, deal, forceLandlord, toBeat, viewFor, type PlayerView, type PlayEvent, type Seat,
} from '../src/core/game.ts';
import { identify, identifyCounts, validatePlay } from '../src/core/patterns.ts';
import { mulberry32, shuffle } from '../src/core/rng.ts';

const C = (t: string): number[] => countRanks(parseCards(t));
const groups = (t: string): string[] => decompose(C(t)).groups.map((g) => g.type).sort();
const labels = (cards: number[]): number[] => cards.map(rankOf).sort((a, b) => a - b);

/** 殘局視角：把沒有提到的牌全部放進歷史，讓記牌器正確推得外面的牌。 */
function endgameView(o: {
  seat: Seat; landlord: Seat; hands: [string, string, string]; last?: { seat: Seat; cards: string };
}): PlayerView {
  const used = new Array(15).fill(0);
  const take = (t: string): number[] => t.trim().split(/\s+/).filter(Boolean).map((tok) => {
    if (tok === 'BJ') return 52;
    if (tok === 'RJ') return 53;
    const r = rankOf(parseCards(tok)[0]!);
    return r * 4 + used[r]++;
  });
  const hands = o.hands.map(take);
  const lastCards = o.last ? take(o.last.cards) : [];
  const gone = new Set([...hands.flat(), ...lastCards]);
  const history: PlayEvent[] = fullDeck().filter((c) => !gone.has(c))
    .map((c) => ({ seat: o.landlord, cards: [c], pattern: identify([c]) }));
  let last: PlayEvent | null = null;
  if (o.last) {
    last = { seat: o.last.seat, cards: lastCards, pattern: identify(lastCards) };
    history.push(last);
    for (let s = (o.last.seat + 1) % 3; s !== o.seat; s = (s + 1) % 3) history.push({ seat: s as Seat, cards: [], pattern: null });
  }
  return {
    seat: o.seat, phase: 'play', hand: sortDesc(hands[o.seat]!),
    counts: hands.map((h) => h.length) as [number, number, number],
    landlord: o.landlord, bottom: [], bids: [], robs: 0, doubles: [1, 1, 1], history, last, bombs: 0, rockets: 0,
  };
}
const ask = (v: PlayerView, level: 'master' | 'legend' = 'legend'): number[] =>
  labels(decidePlay(v, level, { rng: mulberry32(1) }).cards);

describe('拆牌引擎', () => {
  it('優先順子而非散單', () => expect(groups('3 4 5 6 7')).toEqual(['straight']));
  it('連對與飛機', () => {
    expect(groups('3 3 4 4 5 5')).toEqual(['pairs']);
    expect(groups('3 3 3 4 4 4 7 9')).toEqual(['plane1']);
    expect(groups('3 3 3 4 4 4 7 7 9 9')).toEqual(['plane2']);
  });
  it('重疊順子拆成兩條', () => expect(groups('3 4 5 6 6 7 7 8 9 10')).toEqual(['straight', 'straight']));
  it('三張帶走最小的零牌', () => {
    const d = decompose(C('9 9 9 3 K'));
    expect(d.turns).toBe(2);
    expect(d.groups.find((g) => g.type === 'triple1')!.ranks).toContain(0);
  });
  it('保留炸彈與王炸', () => {
    expect(groups('7 7 7 7 K K 3 3 A')).toContain('bomb');
    expect(groups('BJ RJ 3 4 9')).toContain('rocket');
  });
  it('剩四張加兩個零頭時改走四帶二', () => expect(groups('7 7 7 7 3 9')).toEqual(['four1']));
  it('任意手牌：分組恰好用完所有牌且每組合法', () => {
    const rng = mulberry32(11);
    for (let i = 0; i < 400; i++) {
      const hand = countRanks(shuffle(fullDeck(), rng).slice(0, 5 + (i % 16)));
      const d = decompose(hand);
      let rest = hand;
      for (const g of d.groups) {
        const c = new Array(15).fill(0);
        for (const r of g.ranks) c[r]++;
        expect(identifyCounts(c)).not.toBeNull();
        rest = minus(rest, g.ranks);
      }
      expect(rest.every((n) => n === 0)).toBe(true);
      expect(d.groups).toHaveLength(d.turns);
    }
  });
});

describe('叫牌評估', () => {
  it('強牌叫、爛牌不叫', () => {
    const strong = 'BJ RJ 2 2 A A K K K 9 9 9 8 8 7 6 5';
    const weak = '3 4 4 5 6 6 8 9 9 10 J J Q K 7 7 3';
    expect(featureWinRate(C(strong))).toBeGreaterThan(0.75);
    expect(featureWinRate(C(weak))).toBeLessThan(0.35);
    for (const level of ['novice', 'adept', 'master'] as const) {
      const view = (h: string): PlayerView => ({
        ...viewFor(deal(mulberry32(1), 1, 0), 0), hand: sortDesc(parseCards(h)),
      });
      expect(decideBid(view(strong), LEVELS[level], mulberry32(2))).toBe(true);
      expect(decideBid(view(weak), LEVELS[level], mulberry32(2))).toBe(false);
    }
  });
});

describe('記牌', () => {
  it('推算外面剩餘牌、可能的炸彈與王', () => {
    const v = endgameView({ seat: 0, landlord: 0, hands: ['3 A', '5 5 5 5 BJ', '9 RJ 2'] });
    const t = track(v);
    expect(total(t.unseen)).toBe(8);
    expect(t).toMatchObject({ jokersOut: 2, twosOut: 1, possibleBombs: [2], rocketPossible: true });
  });
  it('實戰中 unseen 永遠等於另外兩家真實手牌', () => {
    const g = deal(mulberry32(77), 1, 0);
    forceLandlord(g, 0);
    while (g.phase === 'play') {
      const s = g.turn;
      const v = viewFor(g, s);
      const real = countRanks([0, 1, 2].filter((q) => q !== s).flatMap((q) => g.hands[q as Seat]));
      expect(track(v).unseen).toEqual(real);
      applyPlay(g, s, decidePlay(v, 'novice', { rng: mulberry32(g.history.length) }).cards);
    }
  });
});

describe('殘局', () => {
  it('unbeatable 考慮炸彈、王炸與張數', () => {
    expect(unbeatable(identify(parseCards('2'))!, C('A K 3'), 3)).toBe(true);
    expect(unbeatable(identify(parseCards('2'))!, C('BJ 3'), 3)).toBe(false);
    expect(unbeatable(identify(parseCards('A A'))!, C('5 5 5 5'), 4)).toBe(false);
    expect(unbeatable(identify(parseCards('A A'))!, C('5 5 5 5'), 3)).toBe(true);
    expect(unbeatable(identify(parseCards('3 4 5 6 7'))!, C('4 5 6 7 8'), 4)).toBe(true);
  });
  it('必勝路線：先出外面壓不住的牌，小單留最後', () => {
    const m = findSureWin(C('3 A A 2'), null, C('K K Q 9 5'), 3)!;
    expect(m.ranks).not.toContain(0);
  });
  it('沒有必勝路線時回傳 null', () => expect(findSureWin(C('3 4 6'), null, C('BJ RJ 2 2 A'), 3)).toBeNull());
  it('完全資訊求解', () => {
    const w = (a: string, b: string, c: string) => makeWorld([C(a), C(b), C(c)], 0, 0, null, 0, 0);
    expect(solve(w('A 3', 'K 5', 'Q 6'), new NodeBudget(5000), new Map())).toBe(true); // 先 A 再 3
    expect(solve(w('3 4', '5', '6'), new NodeBudget(5000), new Map())).toBe(false);
    expect(solve(w('3 3 4', 'A', 'K'), new NodeBudget(5000), new Map())).toBe(true); // 對子對方接不了
  });
  it('預算用盡回傳 null 而不是亂猜', () => {
    const w = makeWorld([C('3 4 5 6 8 9 J Q'), C('3 4 5 7 8 9 K'), C('6 7 10 J Q A')], 0, 0, null, 0, 0);
    expect(solve(w, new NodeBudget(3), new Map())).toBeNull();
  });
});

describe('角色策略', () => {
  it('座位角色', () => {
    expect([roleOf(0, 0), roleOf(1, 0), roleOf(2, 0)]).toEqual(['landlord', 'runner', 'gatekeeper']);
  });
  it('地主：農民報單時不放小單', () => {
    const v = endgameView({ seat: 0, landlord: 0, hands: ['3 8 8 K', '9', '4 5 5 6 7 10'] });
    expect(ask(v)).toEqual([5, 5]);
  });
  it('地主：農民報雙時不放小對', () => {
    const base = { seat: 0, landlord: 0, hand: C('4 4 6 9 J 2'), prev: null, prevSeat: 0 };
    expect(policyMove({ ...base, left: [6, 2, 9] })!.type).not.toBe('pair');
    expect(policyMove({ ...base, left: [6, 9, 9] })!.ranks).toEqual([1, 1]); // 平時會先走小對
  });
  it('農民：隊友剩一張且緊接在後，餵最小單張', () => {
    // 座位 1 出完直接輪到隊友 2，地主 0 來不及攔
    const v = endgameView({ seat: 1, landlord: 0, hands: ['5 7 9 J K 2', '3 4 8 9 J', '6'] });
    expect(ask(v)).toEqual([0]);
  });
  it('農民：不炸隊友、不壓隊友的大牌', () => {
    const v = endgameView({
      seat: 2, landlord: 0, hands: ['5 7 8 9 J K 4 4', '3 6 9', '5 5 5 5 7 9 J 2'], last: { seat: 1, cards: 'A' },
    });
    expect(ask(v)).toEqual([]);
  });
  it('守門員：隊友出小單時頂牌擋地主過橋', () => {
    const m = policyMove({
      seat: 2, landlord: 0, left: [12, 11, 12], hand: C('3 4 5 6 7 9 9 J J K A 8'),
      prev: identify(parseCards('5')), prevSeat: 1, teamwork: true,
    });
    expect(m?.type).toBe('single');
    expect(m!.rank).toBeGreaterThanOrEqual(8);
  });
  it('農民：地主報單，隊友的小單必須頂上去', () => {
    const v = endgameView({
      seat: 2, landlord: 0, hands: ['Q', '4 6 6', '3 7 A'], last: { seat: 1, cards: '5' },
    });
    expect(ask(v)).toEqual([11]);
  });
  it('能一手走完就直接走', () => {
    const v = endgameView({ seat: 0, landlord: 0, hands: ['3 4 5 6 7 8', '9', '10'] });
    expect(ask(v)).toEqual([0, 1, 2, 3, 4, 5]);
  });
});

describe('引擎整合', () => {
  it('各難度整局皆合法', () => {
    for (const level of ['novice', 'adept', 'master'] as const) {
      for (let seed = 0; seed < 6; seed++) {
        const g = deal(mulberry32(seed + 300), 1, (seed % 3) as Seat);
        forceLandlord(g, (seed % 3) as Seat);
        const rng = mulberry32(seed);
        let n = 0;
        while (g.phase === 'play') {
          const v = viewFor(g, g.turn);
          expect(() => applyPlay(g, g.turn, decidePlay(v, level, { rng }).cards)).not.toThrow();
          expect(++n).toBeLessThan(300);
        }
      }
    }
  });
  it('提示全部合法、不重複；無牌可壓回傳空', () => {
    const g = deal(mulberry32(8), 1, 0);
    forceLandlord(g, 0);
    while (g.phase === 'play') {
      const v = viewFor(g, g.turn);
      const hs = hints(v);
      const prev = toBeat(g, g.turn);
      for (const h of hs) expect(validatePlay(h, prev)).not.toBeNull();
      expect(new Set(hs.map((h) => labels(h).join())).size).toBe(hs.length);
      if (!prev) expect(hs.length).toBeGreaterThan(0);
      applyPlay(g, g.turn, hs[0] ?? []);
    }
  });
});
