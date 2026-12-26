/** 大廳：選角、選場次、領救濟。 */
import { setVolumes, sound } from '../audio/synth.ts';
import { setVoice, voiceAvailable } from '../audio/voice.ts';
import { CHARACTER_LIST, CHARACTERS, pickLine, type CharacterId } from '../characters/index.ts';
import { Portrait } from '../characters/portrait.ts';
import { canClaimRelief, claimRelief, freshProfile, profileStore, RELIEF_BEANS } from '../store/profile.ts';
import { ROOMS, type Room } from '../store/rooms.ts';
import { fmt, h, icon } from './dom.ts';

export class Lobby {
  readonly el: HTMLElement;
  private readonly store = profileStore();
  private readonly enter: (room: Room) => void;
  private hero: Portrait;
  private bubbleTimer = 0;

  constructor(enter: (room: Room) => void) {
    this.enter = enter;
    this.hero = new Portrait(this.store.data.character, 'hero');
    this.el = h('main.lobby', { 'data-testid': 'lobby' });
    this.render();
  }

  destroy(): void {
    clearTimeout(this.bubbleTimer);
    this.el.remove();
  }

  render(): void {
    const p = this.store.data;
    const me = CHARACTERS[p.character];
    const rate = p.games ? `${Math.round((p.wins / p.games) * 100)}%` : '—';
    const stat = (label: string, value: string): HTMLElement => h('div', null, h('dt', null, label), h('dd', null, value));
    const bubble = h('div.bubble.hero-bubble', { role: 'status' });

    this.el.replaceChildren(
      h('div.sky', { 'aria-hidden': 'true', html: streetScene() }),
      h('header.lobby-top', null,
        h('h1', null, '燈市鬥地主'),
        h('div.purse-box', null, icon('bean'), h('b', { 'data-testid': 'beans' }, fmt(p.beans)),
          canClaimRelief(p) ? h('button.btn.small.primary', { type: 'button', 'data-testid': 'relief', onclick: () => this.relief() }, `領救濟 ${fmt(RELIEF_BEANS)}`) : null),
        h('nav', null,
          h('button.tool', { type: 'button', 'aria-label': '玩法', onclick: () => this.el.append(rulesDialog()) }, icon('book'), h('span', null, '玩法')),
          h('button.tool', { type: 'button', 'aria-label': '設定', 'data-testid': 'settings', onclick: () => this.el.append(settingsDialog(() => this.render())) }, icon('gear'), h('span', null, '設定')))),
      h('section.who', { 'aria-label': '選擇角色' },
        h('div.hero-window', { style: `--tone:${me.color};--glow:${me.glow}` }, this.hero.el, bubble),
        h('div.who-text', null, h('h2', null, me.name, h('small', null, me.title)), h('p', null, me.bio)),
        h('div.cast', { role: 'radiogroup' }, ...CHARACTER_LIST.map((c) => this.castButton(c.id, bubble)))),
      h('section.rooms', { 'aria-label': '選擇場次' },
        ...ROOMS.map((r) => this.roomCard(r)),
        h('dl.stats', null, stat('對局', String(p.games)), stat('勝率', rate), stat('連勝', String(p.streak)), stat('最佳連勝', String(p.bestStreak)), stat('炸彈', String(p.bombs)), stat('春天', String(p.springs)))));
  }

  private castButton(id: CharacterId, bubble: HTMLElement): HTMLElement {
    const c = CHARACTERS[id];
    const p = this.store.data;
    const open = p.unlocked.includes(id);
    return h(`button.cast-btn${p.character === id ? '.on' : ''}${open ? '' : '.locked'}`, {
      type: 'button', role: 'radio', 'aria-checked': String(p.character === id), 'data-testid': `char-${id}`, style: `--tone:${c.color};--glow:${c.glow}`,
      'aria-label': open ? c.name : `${c.name}，再贏 ${c.unlockWins - p.wins} 局解鎖`,
      onclick: () => {
        if (!open) {
          this.toast(bubble, `再贏 ${Math.max(1, c.unlockWins - p.wins)} 局，${c.name}就會加入。`);
          sound('pass');
          return;
        }
        sound('call');
        this.store.save({ ...p, character: id });
        this.hero = new Portrait(id, 'hero');
        this.render();
        this.hero.setMood('happy', 1800);
        this.toast(this.el.querySelector('.hero-bubble')!, pickLine(id, 'greet'));
      },
    }, new Portrait(id).el, open ? null : icon('lock', 'lock'), h('span', null, open ? c.name : `${Math.max(1, c.unlockWins - p.wins)} 勝解鎖`));
  }

  private roomCard(r: Room): HTMLElement {
    const ok = this.store.data.beans >= r.min;
    return h(`button.room.room-${r.id}${ok ? '' : '.closed'}${this.store.data.lastRoom === r.id && ok ? '.last' : ''}`, {
      type: 'button', 'data-testid': `room-${r.id}`, 'aria-disabled': String(!ok),
      onclick: () => {
        if (!ok) {
          sound('pass');
          this.toast(this.el.querySelector('.hero-bubble')!, `${r.name}要帶 ${fmt(r.min)} 福豆才能入座。`);
          return;
        }
        sound('rob');
        this.store.save({ ...this.store.data, lastRoom: r.id });
        this.enter(r);
      },
    },
    h('span.room-stars', { 'aria-label': `難度 ${r.stars}` }, ...Array.from({ length: r.stars }, () => icon('star'))),
    h('strong', null, r.name), h('em', null, r.place), h('span.room-blurb', null, r.blurb),
    h('span.room-foot', null, h('span', null, '底分 ', h('b', null, fmt(r.base))), h('span', null, ok ? '入場 ' : '還差 ', h('b', null, fmt(ok ? r.min : r.min - this.store.data.beans)))));
  }

  private relief(): void {
    this.store.save(claimRelief(this.store.data));
    sound('coin');
    this.hero.setMood('happy', 1800);
    this.render();
  }

  private toast(bubble: Element, text: string): void {
    bubble.textContent = text;
    bubble.classList.add('on');
    clearTimeout(this.bubbleTimer);
    this.bubbleTimer = window.setTimeout(() => bubble.classList.remove('on'), 2800);
  }
}

function dialog(title: string, ...body: HTMLElement[]): HTMLElement {
  const close = (): void => {
    veil.remove();
    removeEventListener('keydown', esc);
  };
  const esc = (e: KeyboardEvent): void => {
    if (e.key === 'Escape') close();
  };
  addEventListener('keydown', esc);
  const veil = h('div.veil', { role: 'dialog', 'aria-modal': 'true', 'aria-label': title, onclick: (e: Event) => e.target === veil && close() },
    h('div.dialog', null, h('h2', null, title), ...body, h('div.row', null, h('button.btn.primary', { type: 'button', 'data-testid': 'dialog-close', onclick: close }, '好'))));
  return veil;
}

export function settingsDialog(onChange: () => void): HTMLElement {
  const store = profileStore();
  const s = store.data.settings;
  const commit = (): void => {
    store.save();
    setVolumes(s.sfx, s.music);
    setVoice(s.voice);
    onChange();
  };
  const slider = (label: string, key: 'sfx' | 'music'): HTMLElement => h('label.set', null, h('span', null, label),
    h('input', { type: 'range', min: 0, max: 1, step: 0.05, value: s[key], oninput: (e: Event) => { s[key] = Number((e.target as HTMLInputElement).value); commit(); }, onchange: () => sound('play') }));
  const toggle = (label: string, key: 'voice' | 'counter' | 'timer', note = ''): HTMLElement => h('label.set', null, h('span', null, label, note ? h('small', null, note) : null),
    h('input.switch', { type: 'checkbox', checked: s[key], onchange: (e: Event) => { s[key] = (e.target as HTMLInputElement).checked; commit(); } }));
  const paces: [string, number][] = [['悠閒', 1.4], ['標準', 1], ['快速', 0.55]];
  const pace = h('div.seg', { role: 'radiogroup', 'aria-label': '節奏' }, ...paces.map(([label, v]) => h(`button${s.pace === v ? '.on' : ''}`, {
    type: 'button', role: 'radio', 'aria-checked': String(s.pace === v),
    onclick: (e: Event) => {
      s.pace = v;
      commit();
      for (const b of pace.children) {
        b.classList.toggle('on', b === e.target);
        b.setAttribute('aria-checked', String(b === e.target));
      }
    },
  }, label)));
  let armed = false;
  const reset = h('button.btn.small', { type: 'button', onclick: () => {
    if (!armed) {
      armed = true;
      reset.textContent = '再按一次，清除全部紀錄';
      reset.classList.add('danger');
      return;
    }
    store.save(freshProfile());
    location.reload();
  } }, '重設存檔');
  return dialog('設定', slider('音效', 'sfx'), slider('音樂', 'music'),
    toggle('語音報牌', 'voice', voiceAvailable() ? '' : '這台裝置沒有內建中文語音'),
    toggle('記牌器', 'counter'), toggle('出牌倒數', 'timer', '關閉後可以慢慢想'),
    h('div.set', null, h('span', null, '節奏'), pace), h('div.set', null, h('span', null, '存檔'), reset));
}

function rulesDialog(): HTMLElement {
  return dialog('玩法', h('div.rules', { html: `
    <p>三人一桌，叫到地主的人拿走三張底牌，一個人對兩個農民。地主先出完牌就贏；任何一位農民先出完，兩位農民都贏。</p>
    <h3>牌型</h3>
    <ul><li><b>單張、對子、三張</b>，三張可帶一張或一對</li><li><b>順子</b>：五張以上連續單牌，最大到 A</li><li><b>連對</b>：三對以上連續對子</li>
    <li><b>飛機</b>：兩組以上連續三張，可帶同數量的單牌或對子</li><li><b>四帶二</b>：四張帶兩張單牌或兩對，不算炸彈</li><li><b>炸彈</b>：四張同點；<b>王炸</b>：兩張王，最大</li></ul>
    <h3>倍數</h3><p>每次搶地主、每個炸彈、王炸、春天、反春天各乘以 2。加倍乘以 2，超級加倍乘以 4，只影響你和對家之間的輸贏。</p>
    <h3>操作</h3><p>點牌選取，或按住滑過多張牌，系統會自動挑出順子、連對等牌型。鍵盤：空白鍵提示、Enter 出牌、P 不要、Esc 取消選取、A 托管、C 記牌器。</p>` }));
}

/** 夜市街景：屋簷剪影、燈籠串、月亮 */
function streetScene(): string {
  const lantern = (x: number, y: number, s: number, c: string, d: number): string =>
    `<g transform="translate(${x} ${y}) scale(${s})"><g class="sway" style="animation-delay:${d}s"><path d="M0 -30 V-16" stroke="#6b4a3a" stroke-width="2"/><ellipse cy="4" rx="46" ry="44" fill="${c}" opacity=".16"/><path d="M-9 -18 H9 V-13 H-9Z M-9 21 H9 V26 H-9Z" fill="#7a4a24"/><path d="M-10 -13 H10 C24 -4 24 12 10 21 H-10 C-24 12 -24 -4 -10 -13Z" fill="${c}"/><path d="M-4 -13 C-9 -4 -9 12 -4 21 M4 -13 C9 -4 9 12 4 21" stroke="#fff2c4" stroke-opacity=".55" stroke-width="1.500" fill="none"/><path d="M0 26 V40" stroke="${c}" stroke-width="3"/></g></g>`;
  const string = (y0: number, sag: number, x0: number, x1: number, n: number, s: number, seed: number): string => {
    const at = (t: number): [number, number] => [x0 + (x1 - x0) * t, y0 + sag * 4 * t * (1 - t)];
    const pts = Array.from({ length: n }, (_, i) => at((i + 0.5) / n));
    return `<path d="M${x0} ${y0} Q${(x0 + x1) / 2} ${y0 + sag * 2} ${x1} ${y0}" stroke="#4b3550" stroke-width="2.500" fill="none"/>`
      + pts.map(([x, y], i) => lantern(x, y + 30 * s, s, ['#e8502f', '#f2a63a', '#d93a4e', '#f07a35'][(i + seed) % 4]!, -((i * 1.7 + seed) % 5))).join('');
  };
  const roof = (x: number, y: number, w: number, hgt: number, f: string, win: string): string =>
    `<path d="M${x - 26} ${y} C${x + 10} ${y - 6} ${x + w * 0.2} ${y - 34} ${x + w * 0.28} ${y - 50} H${x + w * 0.72} C${x + w * 0.8} ${y - 34} ${x + w - 10} ${y - 6} ${x + w + 26} ${y} L${x + w} ${y + 12} H${x}Z" fill="${f}"/><rect x="${x + 10}" y="${y + 10}" width="${w - 20}" height="${hgt}" fill="${f}"/>`
    + Array.from({ length: Math.floor(w / 46) }, (_, i) => `<rect x="${x + 26 + i * 44}" y="${y + 34}" width="22" height="30" rx="3" fill="${win}" opacity="${0.35 + ((i * 37 + x) % 50) / 100}"/>`).join('');
  const stars = Array.from({ length: 70 }, (_, i) => `<circle cx="${(i * 197) % 1600}" cy="${(i * 83) % 420}" r="${0.8 + (i % 3) * 0.6}" fill="#fff4d8" opacity="${0.25 + (i % 5) * 0.12}"/>`).join('');
  return `<svg viewBox="0 0 1600 900" preserveAspectRatio="xMidYMid slice"><defs><linearGradient id="nsky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#0d1330"/><stop offset=".5" stop-color="#2a1f4d"/><stop offset=".82" stop-color="#6b2f4e"/><stop offset="1" stop-color="#a3482f"/></linearGradient><radialGradient id="nmoon"><stop offset="0" stop-color="#fff6d6"/><stop offset=".26" stop-color="#ffeab0"/><stop offset=".28" stop-color="#ffd98a" stop-opacity=".25"/><stop offset="1" stop-color="#ffd98a" stop-opacity="0"/></radialGradient></defs>
  <rect width="1600" height="900" fill="url(#nsky)"/>${stars}<circle cx="1330" cy="170" r="230" fill="url(#nmoon)"/>
  <g>${roof(-20, 640, 230, 300, '#20183c', '#ffca6b')}${roof(230, 690, 190, 260, '#1b1535', '#ff9d52')}${roof(960, 660, 250, 300, '#20183c', '#ffca6b')}${roof(1230, 600, 210, 340, '#1b1535', '#ffb35c')}${roof(1290, 520, 90, 80, '#1b1535', '#ffd98a')}${roof(1450, 680, 210, 260, '#20183c', '#ff9d52')}</g>
  <g>${roof(60, 780, 280, 200, '#120e26', '#ffb24d')}${roof(390, 810, 240, 200, '#120e26', '#ffd070')}${roof(700, 790, 300, 200, '#120e26', '#ff9d52')}${roof(1060, 800, 260, 200, '#120e26', '#ffca6b')}${roof(1370, 780, 260, 200, '#120e26', '#ffb24d')}</g>
  ${string(40, 70, -40, 860, 7, 1.1, 0)}${string(20, 60, 740, 1660, 7, 0.95, 2)}</svg>`;
}
