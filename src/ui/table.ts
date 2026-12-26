/** 牌桌：串起規則引擎、AI、手牌操作、特效與音效的對局控制器。 */
import { ai } from '../ai/client.ts';
import { hints } from '../ai/engine.ts';
import { track } from '../ai/tracker.ts';
import { announce } from '../audio/voice.ts';
import { setMusicMood, sound } from '../audio/synth.ts';
import { CHARACTER_LIST, CHARACTERS, pickLine, type CharacterId, type LineEvent } from '../characters/index.ts';
import { Portrait } from '../characters/portrait.ts';
import { RANK_LABELS, rankOf, sortDesc, type Card } from '../core/cards.ts';
import {
  applyBid, applyDouble, applyPlay, deal, finish, liveMultiplier, nextSeat, SEATS, toBeat, viewFor,
  type GameState, type PlayEvent, type Seat,
} from '../core/game.ts';
import { PATTERN_NAMES, validatePlay } from '../core/patterns.ts';
import { mulberry32, randomSeed } from '../core/rng.ts';
import type { DoubleChoice, SettleResult } from '../core/settle.ts';
import { applyOutcome, profileStore } from '../store/profile.ts';
import type { Room } from '../store/rooms.ts';
import { cardBack, cardEl } from './card-face.ts';
import { fmt, h, icon } from './dom.ts';
import { Effects } from './effects.ts';
import { HandView } from './hand.ts';
import { settlementPanel } from './settlement.ts';

const ME: Seat = 0;
const TURN_SECONDS = 25;
const PITCH = [1, 0.8, 1.25];

class Left extends Error {}

interface SeatView {
  seat: Seat;
  el: HTMLElement;
  portrait: Portrait;
  beans: HTMLElement;
  count: HTMLElement;
  role: HTMLElement;
  dbl: HTMLElement;
  bubble: HTMLElement;
  clock: HTMLElement;
  zone: HTMLElement;
  bubbleTimer: number;
}

export class Table {
  readonly el: HTMLElement;
  private readonly room: Room;
  private readonly leave: () => void;
  private readonly store = profileStore();
  private readonly fx: Effects;
  private readonly hand = new HandView();
  private readonly seats: SeatView[];
  private readonly actions = h('div.actions', { 'data-testid': 'actions' });
  private readonly tag = h('div.pick-tag', { 'aria-live': 'polite' });
  private readonly bottomEl = h('div.bottom-cards');
  private readonly multEl = h('b.mult', { 'data-testid': 'multiplier' }, '1');
  private readonly counterEl = h('div.counter', { 'data-testid': 'counter' });
  private readonly deck = h('div.deck');
  private readonly autoBtn: HTMLElement;
  private readonly counterBtn: HTMLElement;
  private readonly autoBar: HTMLElement;
  private g!: GameState;
  private balances: [number, number, number];
  private dead = false;
  private auto = false;
  private idleTurns = 0;
  /** 目前等待玩家操作的收尾函式；托管開啟時由它接手 */
  private takeover: (() => void) | null = null;

  constructor(room: Room, leave: () => void, openSettings: () => void) {
    this.room = room;
    this.leave = leave;
    const mine = this.store.data.character;
    const others = CHARACTER_LIST.map((c) => c.id).filter((id) => id !== mine);
    for (let i = others.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [others[i], others[j]] = [others[j]!, others[i]!];
    }
    // 賭神殿固定由鶴九坐鎮
    if (room.id === 'summit' && mine !== 'crane') others.sort((a, b) => Number(b === 'crane') - Number(a === 'crane'));
    this.balances = [this.store.data.beans, this.botBeans(), this.botBeans()];
    this.seats = SEATS.map((s) => this.makeSeat(s, s === ME ? mine : others[s - 1]!));

    this.autoBtn = h('button.tool', { type: 'button', title: '托管（A）', 'aria-label': '托管', 'data-testid': 'auto', onclick: () => this.setAuto(!this.auto) }, icon('auto'), h('span', null, '托管'));
    this.counterBtn = h('button.tool', { type: 'button', title: '記牌器（C）', 'aria-label': '記牌器', 'data-testid': 'counter-toggle', onclick: () => this.toggleCounter() }, icon('counter'), h('span', null, '記牌'));
    this.autoBar = h('button.auto-bar', { type: 'button', hidden: true, onclick: () => this.setAuto(false) }, '托管中，點這裡拿回主導權');

    const stage = h('div.stage', null,
      h('div.felt', { 'aria-hidden': 'true' }, h('div.crest')),
      h('header.bar', null,
        h('div.bar-left', null,
          h('button.tool', { type: 'button', title: '回大廳', 'aria-label': '回大廳', 'data-testid': 'leave', onclick: () => this.askLeave() }, icon('back'), h('span', null, '離桌')),
          h('div.room-tag', null, h('b', null, room.name), h('span', null, `底分 ${fmt(room.base)}`))),
        h('div.bar-mid', null, this.bottomEl, h('div.mult-box', null, h('span', null, '倍數'), this.multEl)),
        h('div.bar-right', null, this.counterBtn, this.autoBtn,
          h('button.tool', { type: 'button', title: '設定', 'aria-label': '設定', onclick: openSettings }, icon('gear'), h('span', null, '設定')))),
      this.counterEl, this.deck,
      ...this.seats.map((s) => s.el), ...this.seats.map((s) => s.zone),
      this.actions, this.tag, this.hand.el, this.autoBar);
    this.fx = new Effects(stage);
    this.el = h('main.table', { 'data-testid': 'table' }, stage, this.fx.el);
    this.hand.onChange = () => this.refreshPick();
    stage.addEventListener('pointerdown', (e) => {
      if ((e.target as Element).closest('.felt, .zone')) this.hand.select([]);
    });
    stage.addEventListener('contextmenu', (e) => {
      e.preventDefault();
      this.hand.select([]);
    });
    addEventListener('resize', this.hand.layout);
    addEventListener('keydown', this.onKey);
    this.applyCounterSetting();
  }

  // ───────── 生命週期 ─────────

  async start(): Promise<void> {
    setMusicMood('table');
    this.el.focus();
    try {
      for (let round = 0; ; round++) {
        await this.playRound(round === 0);
        const again = await this.settle();
        if (!again) break;
        if (this.store.data.beans < this.room.min) break;
      }
    } catch (e) {
      if (!(e instanceof Left)) throw e;
      return;
    }
    if (!this.dead) this.leave();
  }

  destroy(): void {
    this.dead = true;
    this.takeover = null;
    removeEventListener('resize', this.hand.layout);
    removeEventListener('keydown', this.onKey);
    this.fx.destroy();
    this.el.remove();
    setMusicMood('lobby');
  }

  private askLeave(): void {
    const playing = this.g && this.g.phase !== 'over' && this.g.phase !== 'redeal';
    if (!playing) {
      this.leave();
      return;
    }
    const close = (): void => dlg.remove();
    const cost = this.forfeitCost();
    const dlg = h('div.veil', { role: 'dialog', 'aria-modal': 'true' }, h('div.dialog', null,
      h('h2', null, '現在離桌？'),
      h('p', null, `牌局還沒結束，離桌會以落敗計算，扣 ${fmt(cost)} 福豆。`),
      h('div.row', null,
        h('button.btn', { type: 'button', onclick: close }, '繼續打'),
        h('button.btn.danger', { type: 'button', 'data-testid': 'confirm-leave', onclick: () => {
          this.store.save(applyOutcome(this.store.data, { won: false, wasLandlord: this.g.landlord === ME, delta: -cost, bombs: 0, spring: false }).profile);
          this.leave();
        } }, '認輸離桌'))));
    this.el.append(dlg);
  }

  private forfeitCost(): number {
    return Math.min(this.store.data.beans, this.room.base * liveMultiplier(this.g, ME));
  }

  private check(): void {
    if (this.dead) throw new Left();
  }

  private async wait(ms: number): Promise<void> {
    await new Promise((r) => setTimeout(r, ms * this.store.data.settings.pace));
    this.check();
  }

  // ───────── 一局 ─────────

  private async playRound(first: boolean): Promise<void> {
    for (;;) {
      this.reset();
      this.g = deal(mulberry32(randomSeed()), this.room.base);
      await this.animateDeal();
      if (first) this.greet();
      first = false;
      await this.bidding();
      if (this.g.phase !== 'redeal') break;
      this.fx.banner('流局重發', 'plain');
      await this.wait(1300);
    }
    await this.crown();
    await this.doubling();
    await this.playing();
  }

  private reset(): void {
    this.idleTurns = 0;
    this.actions.replaceChildren();
    this.hand.set([]);
    this.hand.prev = null;
    this.refreshPick();
    for (const s of this.seats) {
      s.zone.replaceChildren();
      s.role.replaceChildren();
      s.dbl.textContent = '';
      s.el.classList.remove('landlord', 'active', 'danger');
      s.portrait.setMood('idle');
      s.beans.textContent = fmt(this.balances[s.seat]);
      s.count.textContent = '0';
    }
    this.bottomEl.replaceChildren(cardBack('mini'), cardBack('mini'), cardBack('mini'));
    this.multEl.textContent = '1';
  }

  private greet(): void {
    this.say(1, 'greet');
    setTimeout(() => !this.dead && this.say(2, 'greet'), 700);
  }

  private async animateDeal(): Promise<void> {
    this.deck.replaceChildren(...[0, 1, 2, 3].map(() => cardBack()));
    this.deck.classList.add('on');
    const origin = this.deck.getBoundingClientRect();
    const mine: Card[] = [];
    const order = [...this.g.hands[ME]].sort(() => Math.random() - 0.5);
    for (let i = 0; i < 17; i++) {
      mine.push(order[i]!);
      this.hand.set(mine);
      this.hand.dealIn(order[i]!, origin, 260);
      for (const s of [1, 2] as Seat[]) {
        this.seats[s]!.count.textContent = String(i + 1);
        this.flyBack(origin, this.seats[s]!.count.getBoundingClientRect());
      }
      sound('deal');
      await this.wait(62);
    }
    this.deck.classList.remove('on');
    this.refreshCounter();
    await this.wait(320);
  }

  private flyBack(from: DOMRect, to: DOMRect): void {
    const c = cardBack('flying');
    this.fx.el.append(c);
    const w = c.offsetWidth;
    c.animate([
      { transform: `translate(${from.left}px,${from.top}px) rotate(0)`, opacity: 1 },
      { transform: `translate(${to.left + to.width / 2 - w / 2}px,${to.top - w * 0.3}px) rotate(200deg) scale(.6)`, opacity: 0.5 },
    ], { duration: 250, easing: 'ease-out' }).onfinish = () => c.remove();
  }

  private async bidding(): Promise<void> {
    while (this.g.phase === 'call' || this.g.phase === 'rob') {
      const seat = this.g.turn;
      const robbing = this.g.phase === 'rob';
      this.activate(seat);
      let yes: boolean;
      if (seat === ME) {
        yes = await this.choose<boolean>(seat, robbing
          ? [{ label: '不搶', value: false, id: 'norob' }, { label: '搶地主', value: true, id: 'rob', primary: true, note: '×2' }]
          : [{ label: '不叫', value: false, id: 'nocall' }, { label: '叫地主', value: true, id: 'call', primary: true }],
        false, () => ai.bid(viewFor(this.g, ME), 'master'));
      } else {
        yes = await this.think(seat, () => ai.bid(viewFor(this.g, seat), this.room.level));
      }
      applyBid(this.g, seat, yes);
      const word = robbing ? (yes ? '搶地主' : '不搶') : yes ? '叫地主' : '不叫';
      this.status(seat, word, yes);
      announce(word, PITCH[seat]);
      this.say(seat, robbing ? (yes ? 'rob' : 'norob') : yes ? 'call' : 'nocall');
      sound(yes ? (robbing ? 'rob' : 'call') : 'pass');
      if (yes) {
        this.seats[seat]!.portrait.setMood('happy', 1500);
        if (robbing) this.fx.shake(1);
      }
      this.refreshMult();
      await this.wait(620);
    }
    this.activate(null);
    await this.wait(350);
  }

  private async crown(): Promise<void> {
    const lord = this.g.landlord!;
    const view = this.seats[lord]!;
    this.seats.forEach((s) => s.zone.replaceChildren());
    const flips = this.g.bottom.map((c) => cardEl(c, 'mini flip'));
    this.bottomEl.replaceChildren(...flips);
    sound('double');
    await this.wait(520);
    for (const s of this.seats) {
      const isLord = s.seat === lord;
      s.el.classList.toggle('landlord', isLord);
      s.role.replaceChildren(...(isLord ? [icon('crown'), h('span', null, '地主')] : [h('span', null, '農民')]));
    }
    view.portrait.setMood('happy', 1800);
    this.fx.banner(`${this.nameOf(lord)}當地主`, 'plain');
    if (lord === ME) this.hand.set(this.g.hands[ME], this.g.bottom);
    this.updateCounts();
    this.refreshCounter();
    await this.wait(1000);
  }

  private async doubling(): Promise<void> {
    const show = (seat: Seat, c: DoubleChoice): void => {
      applyDouble(this.g, seat, c);
      this.status(seat, c === 1 ? '不加倍' : c === 2 ? '加倍' : '超級加倍', c > 1);
      if (c > 1) {
        this.seats[seat]!.dbl.textContent = `×${c}`;
        this.say(seat, c === 2 ? 'double' : 'super');
        this.seats[seat]!.portrait.setMood('happy', 1500);
        sound('double');
        if (c === 4) this.fx.banner('超級加倍', 'pairs');
      } else sound('pass');
      announce(c === 1 ? '不加倍' : c === 2 ? '加倍' : '超級加倍', PITCH[seat]);
      this.refreshMult();
    };
    // 電腦先各自想好，等玩家選完再一起亮，避免洩漏資訊
    const others = ([1, 2] as Seat[]).map((s) => [s, ai.double(viewFor(this.g, s), this.room.level)] as const);
    const mine = await this.choose<DoubleChoice>(ME, [
      { label: '不加倍', value: 1, id: 'dbl1' },
      { label: '加倍', value: 2, id: 'dbl2', primary: true, note: '×2' },
      { label: '超級加倍', value: 4, id: 'dbl4', hot: true, note: '×4' },
    ], 1, () => ai.double(viewFor(this.g, ME), 'master'));
    show(ME, mine);
    for (const [s, p] of others) {
      const c = await p;
      this.check();
      await this.wait(520);
      show(s, c);
    }
    await this.wait(900);
    this.seats.forEach((s) => s.zone.replaceChildren());
  }

  private async playing(): Promise<void> {
    while (this.g.phase === 'play') {
      const seat = this.g.turn;
      const prev = toBeat(this.g, seat);
      if (!prev) this.seats.forEach((s) => s.zone.replaceChildren());
      this.seats[seat]!.zone.replaceChildren();
      this.activate(seat);
      const cards = seat === ME
        ? await this.humanPlay()
        : await this.think(seat, () => ai.play(viewFor(this.g, seat), this.room.level), prev !== null);
      this.check();
      const victim = this.g.last?.seat ?? null;
      const fromRects = cards.map((c) => (seat === ME ? this.hand.rectOf(c) : undefined));
      const ev = applyPlay(this.g, seat, cards);
      this.renderPlay(ev, fromRects, victim);
      await this.wait(ev.pattern?.type === 'rocket' ? 1900 : ev.pattern?.type === 'bomb' ? 1150 : ev.pattern && ev.cards.length >= 5 ? 760 : 420);
    }
    this.activate(null);
  }

  // ───────── 玩家操作 ─────────

  private choose<T>(
    seat: Seat, opts: { label: string; value: T; id: string; primary?: boolean; hot?: boolean; note?: string }[],
    fallback: T, autopilot: () => Promise<T>,
  ): Promise<T> {
    return new Promise<T>((resolve, reject) => {
      let settled = false;
      const end = (v: T): void => {
        if (settled) return;
        settled = true;
        stop();
        this.takeover = null;
        this.actions.replaceChildren();
        if (this.dead) reject(new Left());
        else resolve(v);
      };
      const stop = this.countdown(seat, () => end(fallback));
      this.takeover = () => void autopilot().then(end);
      this.actions.replaceChildren(...opts.map((o) => h(`button.btn${o.primary ? '.primary' : ''}${o.hot ? '.hot' : ''}`, {
        type: 'button', 'data-testid': o.id, onclick: () => { sound('click'); end(o.value); },
      }, o.label, o.note ? h('small', null, o.note) : null)));
      if (this.auto) setTimeout(() => this.auto && this.takeover?.(), 500 * this.store.data.settings.pace);
    });
  }

  private humanPlay(): Promise<Card[]> {
    const view = viewFor(this.g, ME);
    const prev = toBeat(this.g, ME);
    const tips = hints(view);
    let tip = -1;
    this.hand.prev = prev;
    return new Promise<Card[]>((resolve, reject) => {
      let settled = false;
      const end = (cards: Card[], byPlayer = true): void => {
        if (settled) return;
        settled = true;
        stop();
        this.takeover = null;
        this.playNow = this.hintNow = this.passNow = null;
        this.actions.replaceChildren();
        this.hand.prev = null;
        this.hand.select([]);
        if (byPlayer) this.idleTurns = 0;
        if (this.dead) reject(new Left());
        else resolve(cards);
      };
      const timeout = (): void => {
        end(prev ? [] : tips[0]!, false);
        if (++this.idleTurns >= 2) this.setAuto(true);
      };
      const stop = this.countdown(ME, timeout);
      this.takeover = () => void ai.play(viewFor(this.g, ME), 'master').then((c) => end(c));

      this.passNow = prev ? () => { sound('click'); end([]); } : null;
      this.hintNow = tips.length ? () => {
        tip = (tip + 1) % tips.length;
        this.hand.select(tips[tip]!);
        sound('select');
      } : null;
      this.playNow = () => {
        const cards = this.hand.selection;
        if (validatePlay(cards, prev)) end(cards);
        else this.nudge();
      };
      const btn = (label: string, id: string, cls: string, fn: (() => void) | null): HTMLElement =>
        h(`button.btn${cls}`, { type: 'button', 'data-testid': id, disabled: fn === null, onclick: () => fn?.() }, label);
      if (tips.length === 0) {
        this.actions.replaceChildren(h('span.no-move', null, '沒有牌能壓過'), btn('不要', 'pass', '.primary', this.passNow));
      } else {
        this.actions.replaceChildren(
          btn('不要', 'pass', '', this.passNow), btn('提示', 'hint', '', this.hintNow), btn('出牌', 'play', '.primary', this.playNow));
      }
      this.refreshPick();
      if (this.auto) setTimeout(() => this.auto && this.takeover?.(), 520 * this.store.data.settings.pace);
    });
  }
  private playNow: (() => void) | null = null;
  private hintNow: (() => void) | null = null;
  private passNow: (() => void) | null = null;

  private nudge(): void {
    this.tag.animate([{ translate: '0' }, { translate: '-.5rem' }, { translate: '.5rem' }, { translate: '0' }], { duration: 180, iterations: 2 });
  }

  /** 顯示目前選牌是什麼牌型、能不能出 */
  private refreshPick(): void {
    const cards = this.hand.selection;
    const playBtn = this.actions.querySelector<HTMLButtonElement>('[data-testid=play]');
    if (!cards.length) {
      this.tag.className = 'pick-tag';
      this.tag.textContent = '';
      if (playBtn) playBtn.disabled = true;
      return;
    }
    const prev = this.hand.prev;
    const ok = validatePlay(cards, prev);
    const alone = ok ?? validatePlay(cards, null);
    this.tag.textContent = ok ? `${PATTERN_NAMES[ok.type]}${ok.len > 1 ? ` · ${ok.size} 張` : ''}` : alone ? `${PATTERN_NAMES[alone.type]}，壓不過` : '還不成牌型';
    this.tag.className = `pick-tag on ${ok ? 'ok' : 'bad'}`;
    if (playBtn) playBtn.disabled = !ok;
  }

  private setAuto(on: boolean): void {
    this.auto = on;
    this.idleTurns = 0;
    this.autoBtn.classList.toggle('on', on);
    this.autoBar.hidden = !on;
    this.el.classList.toggle('is-auto', on);
    if (on) this.takeover?.();
  }

  private onKey = (e: KeyboardEvent): void => {
    if (document.querySelector('.veil') || e.ctrlKey || e.metaKey || e.altKey) return;
    const focusedButton = document.activeElement instanceof HTMLButtonElement;
    const k = e.key.toLowerCase();
    if (k === 'enter' && !focusedButton) this.playNow?.();
    else if (k === ' ' && !focusedButton) this.hintNow?.();
    else if (k === 'h') this.hintNow?.();
    else if (k === 'p') this.passNow?.();
    else if (k === 'escape') this.hand.select([]);
    else if (k === 'a') this.setAuto(!this.auto);
    else if (k === 'c') this.toggleCounter();
    else return;
    e.preventDefault();
  };

  /** 回傳停止函式 */
  private countdown(seat: Seat, onEnd: () => void): () => void {
    const clock = this.seats[seat]!.clock;
    if (!this.store.data.settings.timer) return () => {};
    let left = TURN_SECONDS;
    const draw = (): void => {
      clock.textContent = String(left);
      clock.style.setProperty('--p', String(left / TURN_SECONDS));
      clock.classList.toggle('hurry', left <= 5);
    };
    clock.classList.add('on');
    draw();
    const t = setInterval(() => {
      if (this.dead) {
        clearInterval(t);
        return;
      }
      if (document.querySelector('.veil')) return; // 設定或離桌視窗開著時暫停
      left--;
      draw();
      if (left <= 5 && left > 0) sound('tick');
      if (left === 10) this.say(this.g.turn === ME ? nextSeat(ME) : seat, 'slow');
      if (left <= 0) {
        clearInterval(t);
        onEnd();
      }
    }, 1000);
    return () => {
      clearInterval(t);
      clock.classList.remove('on', 'hurry');
    };
  }

  // ───────── 電腦回合 ─────────

  private async think<T>(seat: Seat, ask: () => Promise<T>, quick = true): Promise<T> {
    const s = this.seats[seat]!;
    s.clock.classList.add('on', 'thinking');
    s.clock.textContent = '';
    const mood = setTimeout(() => !this.dead && s.portrait.setMood('thinking'), 420);
    const [answer] = await Promise.all([ask(), this.wait((quick ? 620 : 820) + Math.random() * 520)]);
    clearTimeout(mood);
    this.check();
    s.clock.classList.remove('on', 'thinking');
    if (s.portrait.el.dataset.mood === 'thinking') s.portrait.setMood('idle');
    return answer;
  }

  // ───────── 呈現 ─────────

  private renderPlay(ev: PlayEvent, from: (DOMRect | undefined)[], victim: Seat | null): void {
    const s = this.seats[ev.seat]!;
    if (!ev.pattern) {
      this.status(ev.seat, '不要', false);
      sound('pass');
      announce('不要', PITCH[ev.seat]);
      if (Math.random() < 0.45) this.say(ev.seat, 'pass');
      return;
    }
    const { type } = ev.pattern;
    const ordered = this.arrange(ev);
    const els = ordered.map((c) => cardEl(c, 'played'));
    els.forEach((el, i) => el.style.setProperty('--i', String(i)));
    s.zone.style.setProperty('--n', String(els.length));
    s.zone.replaceChildren(...els);
    const rects = new Map(ev.cards.map((c, i) => [c, from[i]]));
    const src = s.portrait.el.getBoundingClientRect();
    els.forEach((el, i) => {
      const r = el.getBoundingClientRect();
      const o = rects.get(ordered[i]!) ?? src;
      const dx = o.left + o.width / 2 - (r.left + r.width / 2);
      const dy = o.top + o.height / 2 - (r.top + r.height / 2);
      el.animate([
        { translate: `${dx}px ${dy}px`, scale: '1.15', rotate: `${(Math.random() - 0.5) * 30}deg`, opacity: 0.6 },
        { translate: '0 -1.2rem', scale: '1.32', rotate: '0deg', opacity: 1, offset: 0.68 },
        { translate: '0 0', scale: '1', rotate: '0deg', opacity: 1 },
      ], { duration: 290, delay: Math.min(8, i) * 14, easing: 'cubic-bezier(.25,.7,.35,1)', fill: 'backwards' });
    });
    if (ev.seat === ME) this.hand.set(this.g.hands[ME]);
    this.updateCounts();
    this.refreshCounter();
    this.refreshMult();

    const z = s.zone.getBoundingClientRect();
    setTimeout(() => {
      if (this.dead) return;
      sound('play');
      this.fx.puff(z.left + z.width / 2, z.top + z.height * 0.7, Math.min(2, ev.cards.length / 5));
    }, 200);

    const name = PATTERN_NAMES[type];
    let line: LineEvent | null = null;
    if (type === 'rocket') {
      sound('rocket');
      this.fx.rocket();
      setTimeout(() => !this.dead && this.fx.banner('王炸', 'rocket'), 1000);
      line = 'rocket';
    } else if (type === 'bomb') {
      sound('bomb');
      this.fx.bomb(src, innerWidth / 2, innerHeight * 0.42);
      setTimeout(() => !this.dead && this.fx.banner('炸彈', 'bomb'), 230);
      line = 'bomb';
    } else if (type.startsWith('plane')) {
      sound('plane');
      this.fx.plane();
      this.fx.banner(name, 'plane', 0.56);
      line = 'plane';
    } else if (type === 'straight' || type === 'pairs') {
      sound(type === 'straight' ? 'straight' : 'pairs');
      setTimeout(() => !this.dead && this.fx.sweep(z, type === 'straight'), 220);
      this.fx.banner(name, type);
      line = 'combo';
    } else if (Math.random() < 0.22) line = 'lead';

    announce(type === 'single' ? RANK_LABELS[ev.pattern.rank]! : type === 'pair' ? `對${RANK_LABELS[ev.pattern.rank]}` : type === 'plane1' || type === 'plane2' ? '飛機' : name, PITCH[ev.seat]);

    if (type === 'bomb' || type === 'rocket') {
      s.portrait.setMood('happy', 2200);
      setMusicMood('tense');
      const delay = type === 'rocket' ? 1050 : 260;
      setTimeout(() => {
        if (this.dead) return;
        for (const o of this.seats) if (o.seat !== ev.seat) o.portrait.setMood('shocked', 2000);
        if (victim !== null && victim !== ev.seat) this.say(victim, 'hit');
      }, delay);
    } else if (ev.cards.length >= 5) s.portrait.setMood('happy', 1300);

    const left = this.g.hands[ev.seat].length;
    if (left > 0 && left <= 2) {
      s.el.classList.add('danger');
      setMusicMood('tense');
      setTimeout(() => {
        if (this.dead) return;
        sound('alarm');
        this.say(ev.seat, 'last');
      }, 420);
    } else if (line) this.say(ev.seat, line);
  }

  /** 桌面排列：主體在前、帶牌在後，一眼看出牌型 */
  private arrange(ev: PlayEvent): Card[] {
    const p = ev.pattern!;
    const per = p.type.startsWith('triple') || p.type.startsWith('plane') ? 3 : p.type === 'four1' || p.type === 'four2' ? 4 : 0;
    if (!per) return p.type === 'straight' || p.type === 'pairs' ? [...ev.cards].reverse() : ev.cards;
    const main: Card[] = [];
    const wings: Card[] = [];
    const used = new Map<number, number>();
    for (const c of sortDesc(ev.cards).reverse()) {
      const r = rankOf(c);
      const n = used.get(r) ?? 0;
      if (r >= p.rank && r < p.rank + p.len && n < per) {
        main.push(c);
        used.set(r, n + 1);
      } else wings.push(c);
    }
    return [...main, ...wings];
  }

  private status(seat: Seat, text: string, strong: boolean): void {
    this.seats[seat]!.zone.replaceChildren(h(`div.status${strong ? '.strong' : ''}`, null, text));
  }

  private say(seat: Seat, ev: LineEvent): void {
    const s = this.seats[seat]!;
    s.bubble.textContent = pickLine(s.portrait.character, ev);
    s.bubble.classList.remove('on');
    void s.bubble.offsetWidth;
    s.bubble.classList.add('on');
    clearTimeout(s.bubbleTimer);
    s.bubbleTimer = window.setTimeout(() => s.bubble.classList.remove('on'), 2600);
  }

  private activate(seat: Seat | null): void {
    for (const s of this.seats) s.el.classList.toggle('active', s.seat === seat);
  }

  private updateCounts(): void {
    for (const s of this.seats) s.count.textContent = String(this.g.hands[s.seat].length);
  }

  private refreshMult(): void {
    const m = liveMultiplier(this.g, ME);
    if (this.multEl.textContent === String(m)) return;
    this.multEl.textContent = String(m);
    this.multEl.animate([{ scale: '1' }, { scale: '1.7' }, { scale: '1' }], { duration: 420, easing: 'ease-out' });
  }

  private toggleCounter(): void {
    const { data } = this.store;
    data.settings.counter = !data.settings.counter;
    this.store.save();
    sound('click');
    this.applyCounterSetting();
  }

  applyCounterSetting(): void {
    const on = this.store.data.settings.counter;
    this.counterEl.hidden = !on;
    this.counterBtn.classList.toggle('on', on);
  }

  private refreshCounter(): void {
    const left = track(viewFor(this.g, ME)).unseen;
    const cells: HTMLElement[] = [];
    for (let r = 14; r >= 0; r--) {
      const n = left[r]!;
      const label = r === 14 ? '大' : r === 13 ? '小' : RANK_LABELS[r]!;
      cells.push(h(`div.cc${n === 0 ? '.none' : n === 4 ? '.four' : ''}${r >= 12 && n > 0 ? '.big' : ''}`, { 'data-rank': r }, h('span', null, label), h('b', null, n)));
    }
    this.counterEl.replaceChildren(...cells);
  }

  // ───────── 結算 ─────────

  private async settle(): Promise<boolean> {
    const g = this.g;
    const res = finish(g, this.balances);
    const won = (g.winner === g.landlord) === (g.landlord === ME);
    await this.wait(420);
    // 攤開其他人剩下的牌
    for (const s of this.seats) {
      if (s.seat === ME || !g.hands[s.seat].length) continue;
      const els = g.hands[s.seat].map((c, i) => {
        const el = cardEl(c, 'played');
        el.style.setProperty('--i', String(i));
        return el;
      });
      s.zone.style.setProperty('--n', String(els.length));
      s.zone.replaceChildren(...els);
    }
    for (const s of this.seats) {
      const good = (s.seat === g.landlord) === res.landlordWon;
      s.portrait.setMood(good ? 'happy' : 'shocked');
      this.balances[s.seat]! += res.deltas[s.seat]!;
      s.beans.textContent = fmt(this.balances[s.seat]);
    }
    if (res.spring || res.antiSpring) {
      this.fx.spring();
      sound('spring');
      this.fx.banner(res.spring ? '春天' : '反春天', 'spring');
      announce(res.spring ? '春天' : '反春天');
      this.say(g.winner!, 'spring');
      await this.wait(1900);
    } else {
      this.say(g.winner!, 'win');
      const loser = SEATS.find((s) => (s === g.landlord) !== res.landlordWon && s !== ME) ?? SEATS.find((s) => (s === g.landlord) !== res.landlordWon)!;
      setTimeout(() => !this.dead && this.say(loser, 'lose'), 500);
      await this.wait(1100);
    }
    if (won) this.fx.confetti();
    sound(won ? 'win' : 'lose');
    setTimeout(() => !this.dead && sound('coin'), 900);

    const mine = res.deltas[ME];
    const { profile, unlocked } = applyOutcome(this.store.data, {
      won, wasLandlord: g.landlord === ME, delta: mine, spring: res.spring || res.antiSpring,
      bombs: g.history.filter((e) => e.seat === ME && (e.pattern?.type === 'bomb' || e.pattern?.type === 'rocket')).length,
    });
    this.store.save(profile);
    this.setAuto(false);
    setMusicMood('table');
    this.refillBots();

    return new Promise<boolean>((resolve, reject) => {
      const panel = settlementPanel({
        game: g, result: res as SettleResult, won, me: ME, unlocked, room: this.room,
        beans: profile.beans, streak: profile.streak,
        names: SEATS.map((s) => this.nameOf(s)), characters: SEATS.map((s) => this.seats[s]!.portrait.character),
        onNext: (again) => {
          panel.remove();
          if (this.dead) reject(new Left());
          else resolve(again);
        },
      });
      this.el.append(panel);
    });
  }

  private refillBots(): void {
    for (const s of [1, 2] as Seat[]) if (this.balances[s] < this.room.min) this.balances[s] = this.botBeans();
    this.balances[ME] = this.store.data.beans;
  }

  private botBeans(): number {
    return Math.round(Math.max(this.room.min, 1500) * (2.5 + Math.random() * 6) / 10) * 10;
  }

  private nameOf(seat: Seat): string {
    return seat === ME ? '你' : CHARACTERS[this.seats[seat]!.portrait.character].name;
  }

  private makeSeat(seat: Seat, id: CharacterId): SeatView {
    const c = CHARACTERS[id];
    const portrait = new Portrait(id, 'seat-portrait');
    const v: SeatView = {
      seat, portrait,
      beans: h('span', { 'data-testid': `beans-${seat}` }, fmt(this.balances[seat])),
      count: h('b', { 'data-testid': `count-${seat}` }, '0'),
      role: h('div.role'),
      dbl: h('div.dbl'),
      bubble: h('div.bubble', { role: 'status' }),
      clock: h('div.clock'),
      zone: h(`div.zone.zone-${seat}`, { 'data-testid': `zone-${seat}` }),
      el: h('div'),
      bubbleTimer: 0,
    };
    const stack = h('div.stack', { 'aria-label': '剩餘張數' }, cardBack(), cardBack(), cardBack(), v.count);
    v.el = h(`section.seat.seat-${seat}`, { style: `--tone:${c.color}` },
      h('div.frame', null, portrait.el, v.role, v.dbl),
      h('div.plate', null, h('strong', null, seat === ME ? `${c.name}（你）` : c.name), h('span.beans', null, icon('bean'), v.beans)),
      seat === ME ? null : stack, v.clock, v.bubble);
    return v;
  }
}
