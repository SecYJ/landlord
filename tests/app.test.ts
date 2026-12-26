import { describe, expect, it } from 'vitest';
import { smartPick } from '../src/ai/assist.ts';
import { answer } from '../src/ai/protocol.ts';
import { CHARACTER_LIST } from '../src/characters/index.ts';
import { makePen, MOODS } from '../src/characters/kit.ts';
import { parseCards, rankOf } from '../src/core/cards.ts';
import { deal, viewFor } from '../src/core/game.ts';
import { identify } from '../src/core/patterns.ts';
import { mulberry32 } from '../src/core/rng.ts';
import { applyOutcome, claimRelief, freshProfile, RELIEF_BEANS, reviveProfile } from '../src/store/profile.ts';
import { ROOMS } from '../src/store/rooms.ts';
import { LEVELS } from '../src/ai/levels.ts';

describe('拖曳智能選牌', () => {
  const pick = (t: string, prev: string | null = null): string =>
    smartPick(parseCards(t), prev ? identify(parseCards(prev)) : null).cards.map(rankOf).sort((a, b) => a - b).join();
  it.each([
    ['順子中多一張對子', '3 4 5 5 6 7', null, '0,1,2,3,4'],
    ['連對中夾單張', '8 8 9 9 10 10 J', null, '5,5,6,6,7,7'],
    ['整段就是合法牌型', '3 3 3 4 4 4', null, '0,0,0,1,1,1'],
    ['不成牌型時全選', '3 9 K', null, '0,6,10'],
    ['跟單張時挑最小可壓', '5 8 K', '6', '5'],
    ['跟牌時優先不用炸彈', '4 4 4 4 9', '3', '1'],
    ['只剩炸彈能壓就用炸彈', '4 4 4 4 9', 'K', '1,1,1,1'],
  ])('%s', (_, drag, prev, want) => expect(pick(drag, prev)).toBe(want));
});

describe('存檔', () => {
  it('勝負、連勝、角色解鎖', () => {
    let p = freshProfile();
    const win = { won: true, wasLandlord: true, delta: 100, bombs: 1, spring: true };
    p = applyOutcome(p, win).profile;
    p = applyOutcome(p, win).profile;
    const third = applyOutcome(p, win);
    expect(third.unlocked).toEqual(['toad']);
    expect(third.profile).toMatchObject({ beans: 8300, wins: 3, streak: 3, bestStreak: 3, springs: 3, landlordWins: 3 });
    const lost = applyOutcome(third.profile, { ...win, won: false, delta: -99999 }).profile;
    expect(lost).toMatchObject({ beans: 0, streak: 0, bestStreak: 3 });
  });
  it('救濟只在低於門檻時發放，而且不限次數', () => {
    expect(claimRelief({ ...freshProfile(), beans: 5000 }).beans).toBe(5000);
    let p = { ...freshProfile(), beans: 0 };
    for (let i = 1; i <= 5; i++) {
      p = claimRelief({ ...p, beans: 0 });
      expect(p).toMatchObject({ beans: RELIEF_BEANS, reliefs: i });
    }
    expect(RELIEF_BEANS).toBeGreaterThanOrEqual(ROOMS[0]!.min);
  });
  it('損壞的存檔逐欄修復', () => {
    expect(reviveProfile('壞掉了')).toEqual(freshProfile());
    const p = reviveProfile({ beans: 'NaN', wins: 7, character: 'crane', unlocked: ['toad', '???'], settings: { sfx: 9 } });
    expect(p).toMatchObject({ beans: 8000, wins: 7, character: 'rabbit' });
    expect(p.unlocked).toContain('toad');
    expect(p.unlocked).not.toContain('???');
    expect(p.settings.sfx).toBe(1);
  });
});

describe('場次與角色資料', () => {
  it('四個場次底分、門檻、推演量逐級提高', () => {
    expect(ROOMS).toHaveLength(4);
    for (let i = 1; i < 4; i++) {
      expect(ROOMS[i]!.base).toBeGreaterThan(ROOMS[i - 1]!.base);
      expect(ROOMS[i]!.min).toBeGreaterThan(ROOMS[i - 1]!.min);
      expect(LEVELS[ROOMS[i]!.level].worlds).toBeGreaterThan(LEVELS[ROOMS[i - 1]!.level].worlds);
    }
  });
  it('每個角色四種表情皆可繪製且各不相同，漸層 id 不互相衝突', () => {
    for (const c of CHARACTER_LIST) {
      const art = MOODS.map((m) => c.draw(m, makePen()));
      expect(new Set(art.map((a) => a.replace(/c\d+-/g, ''))).size).toBe(4);
      for (const a of art) {
        expect(a.length).toBeGreaterThan(4000);
        expect(a).not.toMatch(/undefined|NaN/);
        for (const [, id] of a.matchAll(/url\(#([^)]+)\)/g)) expect(a).toContain(`id="${id}"`);
      }
      for (const lines of Object.values(c.lines)) expect(lines.length).toBeGreaterThan(0);
    }
  });
  it('Worker 協定可序列化往返', () => {
    const view = structuredClone(viewFor(deal(mulberry32(4), 1, 0), 0));
    expect(typeof answer({ id: 1, kind: 'bid', view, level: 'adept', seed: 5 })).toBe('boolean');
  });
});
