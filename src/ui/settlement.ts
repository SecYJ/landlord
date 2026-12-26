import { CHARACTERS, type CharacterId } from '../characters/index.ts';
import { Portrait } from '../characters/portrait.ts';
import type { GameState, Seat } from '../core/game.ts';
import type { SettleResult } from '../core/settle.ts';
import type { Room } from '../store/rooms.ts';
import { fmt, h, icon } from './dom.ts';

export interface SettlementInfo {
  game: GameState;
  result: SettleResult;
  won: boolean;
  me: Seat;
  room: Room;
  beans: number;
  streak: number;
  names: string[];
  characters: CharacterId[];
  unlocked: CharacterId[];
  onNext(again: boolean): void;
}

export function settlementPanel(o: SettlementInfo): HTMLElement {
  const { game: g, result: r } = o;
  const portrait = new Portrait(o.characters[o.me]!, 'big');
  portrait.setMood(o.won ? 'happy' : 'shocked');

  const parts: [string, string][] = [['底分', fmt(g.baseScore)]];
  if (g.robs) parts.push([`搶地主 ${g.robs} 次`, `×${2 ** g.robs}`]);
  if (g.bombs) parts.push([`炸彈 ${g.bombs} 個`, `×${2 ** g.bombs}`]);
  if (g.rockets) parts.push(['王炸', '×2']);
  if (r.spring) parts.push(['春天', '×2']);
  if (r.antiSpring) parts.push(['反春天', '×2']);
  const lord = g.landlord!;
  if (g.doubles[lord] !== 1) parts.push(['地主加倍', `×${g.doubles[lord]}`]);
  for (const s of [0, 1, 2] as Seat[]) {
    if (s !== lord && g.doubles[s] !== 1) parts.push([`${o.names[s]}加倍`, `×${g.doubles[s]}`]);
  }

  const rows = ([0, 1, 2] as Seat[]).map((s) => h(`tr${s === o.me ? '.me' : ''}`, null,
    h('td', null, o.names[s]!, s === lord ? h('span.lord-chip', null, '地主') : null),
    h('td', null, `×${r.seatMultiplier[s]}`),
    h(`td.${r.deltas[s] >= 0 ? 'gain' : 'loss'}`, { 'data-testid': `delta-${s}` }, `${r.deltas[s] >= 0 ? '+' : '−'}${fmt(Math.abs(r.deltas[s]))}`)));

  const canStay = o.beans >= o.room.min;
  const badge = r.spring ? '春天' : r.antiSpring ? '反春天' : null;
  return h('div.veil.result-veil', { role: 'dialog', 'aria-modal': 'true', 'aria-label': '結算', 'data-testid': 'result' },
    h(`div.result.${o.won ? 'won' : 'lost'}`, null,
      h('div.result-hero', null, portrait.el),
      h('div.result-body', null,
        h('h2', null, o.won ? '贏了' : '輸了', badge ? h('span.badge', null, badge) : null, o.streak >= 2 ? h('span.badge.streak', null, `${o.streak} 連勝`) : null),
        h('div.parts', null, ...parts.map(([a, b]) => h('span', null, a, h('b', null, b)))),
        h('table', null, h('thead', null, h('tr', null, h('th', null, '玩家'), h('th', null, '總倍數'), h('th', null, '福豆'))), h('tbody', null, ...rows)),
        r.capped ? h('p.note', null, '有人的福豆見底，輸贏以實際持有為上限。') : null,
        ...o.unlocked.map((id) => h('p.unlock', null, icon('star'), `新角色加入：${CHARACTERS[id].name}`)),
        canStay ? null : h('p.note', null, `剩下 ${fmt(o.beans)} 福豆，不夠留在${o.room.name}，先回大廳。`),
        h('div.row', null,
          h('span.purse', null, icon('bean'), h('b', { 'data-testid': 'result-beans' }, fmt(o.beans))),
          h('button.btn', { type: 'button', 'data-testid': 'to-lobby', onclick: () => o.onNext(false) }, '回大廳'),
          canStay ? h('button.btn.primary', { type: 'button', 'data-testid': 'again', onclick: () => o.onNext(true) }, '再來一局') : null))));
}
