/** 玩家存檔（localStorage）。讀寫失敗時退回記憶體，不影響遊玩。 */
import { CHARACTER_LIST, type CharacterId } from '../characters/index.ts';
import type { RoomId } from './rooms.ts';

export interface Settings {
  sfx: number;
  music: number;
  voice: boolean;
  counter: boolean;
  /** 出牌倒數 */
  timer: boolean;
  /** 節奏倍率：越小越快 */
  pace: number;
}

export interface Profile {
  version: 1;
  beans: number;
  character: CharacterId;
  unlocked: CharacterId[];
  games: number;
  wins: number;
  landlordGames: number;
  landlordWins: number;
  streak: number;
  bestStreak: number;
  bombs: number;
  springs: number;
  bestGain: number;
  reliefs: number;
  lastRoom: RoomId;
  settings: Settings;
}

export const START_BEANS = 8_000;
export const RELIEF_LINE = 1_000;
export const RELIEF_BEANS = 3_000;
export const STORAGE_KEY = 'lantern-landlord/profile';

export function freshProfile(): Profile {
  return {
    version: 1, beans: START_BEANS, character: 'rabbit',
    unlocked: CHARACTER_LIST.filter((c) => c.unlockWins === 0).map((c) => c.id),
    games: 0, wins: 0, landlordGames: 0, landlordWins: 0, streak: 0, bestStreak: 0, bombs: 0, springs: 0,
    bestGain: 0, reliefs: 0, lastRoom: 'novice',
    settings: { sfx: 0.8, music: 0.35, voice: true, counter: true, timer: true, pace: 1 },
  };
}

const num = (v: unknown, d: number, lo = 0): number => (typeof v === 'number' && Number.isFinite(v) ? Math.max(lo, v) : d);

/** 損壞或舊版存檔逐欄修復，而不是整份丟掉。 */
export function reviveProfile(raw: unknown): Profile {
  const f = freshProfile();
  if (typeof raw !== 'object' || raw === null) return f;
  const r = raw as Partial<Profile>;
  const ids = CHARACTER_LIST.map((c) => c.id);
  const unlocked = ids.filter((id) => f.unlocked.includes(id) || (Array.isArray(r.unlocked) && r.unlocked.includes(id)));
  const s: Partial<Settings> = r.settings ?? {};
  return {
    version: 1,
    beans: Math.floor(num(r.beans, f.beans)),
    character: r.character && unlocked.includes(r.character) ? r.character : f.character,
    unlocked,
    games: num(r.games, 0), wins: num(r.wins, 0), landlordGames: num(r.landlordGames, 0), landlordWins: num(r.landlordWins, 0),
    streak: num(r.streak, 0), bestStreak: num(r.bestStreak, 0), bombs: num(r.bombs, 0), springs: num(r.springs, 0),
    bestGain: num(r.bestGain, 0), reliefs: num(r.reliefs, 0),
    lastRoom: (['novice', 'adept', 'master', 'summit'] as const).find((x) => x === r.lastRoom) ?? 'novice',
    settings: {
      sfx: Math.min(1, num(s.sfx, f.settings.sfx)), music: Math.min(1, num(s.music, f.settings.music)),
      voice: s.voice ?? true, counter: s.counter ?? true, timer: s.timer ?? true, pace: num(s.pace, 1, 0.05),
    },
  };
}

export interface RoundOutcome {
  won: boolean;
  wasLandlord: boolean;
  delta: number;
  bombs: number;
  spring: boolean;
}

/** 更新戰績並回傳新解鎖的角色。純函式，方便測試。 */
export function applyOutcome(p: Profile, o: RoundOutcome): { profile: Profile; unlocked: CharacterId[] } {
  const wins = p.wins + (o.won ? 1 : 0);
  const streak = o.won ? p.streak + 1 : 0;
  const fresh = CHARACTER_LIST.filter((c) => wins >= c.unlockWins && !p.unlocked.includes(c.id)).map((c) => c.id);
  return {
    unlocked: fresh,
    profile: {
      ...p,
      beans: Math.max(0, p.beans + o.delta),
      games: p.games + 1,
      wins,
      landlordGames: p.landlordGames + (o.wasLandlord ? 1 : 0),
      landlordWins: p.landlordWins + (o.wasLandlord && o.won ? 1 : 0),
      streak,
      bestStreak: Math.max(p.bestStreak, streak),
      bombs: p.bombs + o.bombs,
      springs: p.springs + (o.spring && o.won ? 1 : 0),
      bestGain: Math.max(p.bestGain, o.delta),
      unlocked: [...p.unlocked, ...fresh],
    },
  };
}

export const canClaimRelief = (p: Profile): boolean => p.beans < RELIEF_LINE;
export function claimRelief(p: Profile): Profile {
  return canClaimRelief(p) ? { ...p, beans: p.beans + RELIEF_BEANS, reliefs: p.reliefs + 1 } : p;
}

class Store {
  data: Profile;
  constructor() {
    let raw: unknown = null;
    try {
      raw = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? 'null');
    } catch { /* 存檔損壞或禁用儲存 */ }
    this.data = reviveProfile(raw);
  }
  save(next?: Profile): void {
    if (next) this.data = next;
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(this.data));
    } catch { /* 無痕模式等情況：僅保存在記憶體 */ }
  }
}

let store: Store | null = null;
export function profileStore(): Store {
  return (store ??= new Store());
}
