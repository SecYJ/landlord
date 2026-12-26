import type { LevelId } from '../ai/levels.ts';

export type RoomId = 'novice' | 'adept' | 'master' | 'summit';

export interface Room {
  id: RoomId;
  name: string;
  place: string;
  blurb: string;
  base: number;
  /** 入場所需福豆 */
  min: number;
  level: LevelId;
  stars: number;
}

export const ROOMS: readonly Room[] = [
  { id: 'novice', name: '新手場', place: '巷口小攤', blurb: '對手會看錯牌，也常忘記出過什麼', base: 20, min: 200, level: 'novice', stars: 1 },
  { id: 'adept', name: '進階場', place: '臨河茶樓', blurb: '懂配合、會記牌，開始不好對付', base: 100, min: 3_000, level: 'adept', stars: 2 },
  { id: 'master', name: '大師場', place: '月下畫舫', blurb: '推演百種牌況，殘局幾乎不失手', base: 500, min: 15_000, level: 'master', stars: 3 },
  { id: 'summit', name: '賭神殿', place: '燈市最高樓', blurb: '鶴九坐鎮。你的每一次不要，他都記得', base: 2_000, min: 60_000, level: 'legend', stars: 4 },
];

export const roomOf = (id: RoomId): Room => ROOMS.find((r) => r.id === id)!;
