export type LevelId = 'novice' | 'adept' | 'master' | 'legend';

export interface LevelConfig {
  id: LevelId;
  /** 決策評分的隨機擾動幅度（模擬臨場失誤） */
  noise: number;
  /** 忘記小牌的機率 */
  forget: number;
  /** 農民配合細節 */
  teamwork: boolean;
  /** 自己手牌不超過此數時搜尋必勝路線（0 = 關閉） */
  sureWinAt: number;
  /** 蒙地卡羅抽樣的牌況數（0 = 關閉） */
  worlds: number;
  /** 進入模擬的候選走法上限 */
  candidates: number;
  /** 單一玩家手牌 <= 此數且總張數夠少時，用完全資訊搜索取代模擬 */
  solveHand: number;
  solveTotal: number;
  solveNodes: number;
  /** 完全資訊解在評分中的權重（其餘為模擬結果） */
  exactWeight: number;
  /** 依對手過往「不要」與叫牌推測手牌分布 */
  inference: boolean;
  /** 叫牌/加倍使用模擬勝率 */
  bidWorlds: number;
  /** 單次決策的時間上限（毫秒），只在互動模式下作用 */
  timeBudget: number;
}

export const LEVELS: Record<LevelId, LevelConfig> = {
  novice: {
    id: 'novice', noise: 3.2, forget: 0.6, teamwork: false, sureWinAt: 5, worlds: 0, candidates: 0,
    solveHand: 0, solveTotal: 0, solveNodes: 0, exactWeight: 0, inference: false, bidWorlds: 0, timeBudget: 200,
  },
  adept: {
    id: 'adept', noise: 0.8, forget: 0.15, teamwork: true, sureWinAt: 10, worlds: 24, candidates: 5,
    solveHand: 5, solveTotal: 14, solveNodes: 400, exactWeight: 0.4, inference: false, bidWorlds: 0, timeBudget: 400,
  },
  master: {
    id: 'master', noise: 0, forget: 0, teamwork: true, sureWinAt: 20, worlds: 100, candidates: 9,
    solveHand: 8, solveTotal: 20, solveNodes: 1500, exactWeight: 0.5, inference: true, bidWorlds: 80, timeBudget: 800,
  },
  legend: {
    id: 'legend', noise: 0, forget: 0, teamwork: true, sureWinAt: 20, worlds: 320, candidates: 12,
    solveHand: 10, solveTotal: 24, solveNodes: 2500, exactWeight: 0.5, inference: true, bidWorlds: 200, timeBudget: 1300,
  },
};
