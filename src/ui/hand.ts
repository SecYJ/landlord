/** 玩家手牌：點選、拖曳滑選、智能高亮。 */
import { smartPick } from '../ai/assist.ts';
import { sortDesc, type Card } from '../core/cards.ts';
import type { Pattern } from '../core/patterns.ts';
import { sound } from '../audio/synth.ts';
import { cardEl } from './card-face.ts';
import { h } from './dom.ts';

export class HandView {
  readonly el: HTMLElement;
  private cards: Card[] = [];
  private els = new Map<Card, HTMLDivElement>();
  private picked = new Set<Card>();
  private drag: { from: number; to: number; id: number } | null = null;
  private gap = 0;
  private x0 = 0;
  /** 目前需要壓過的牌，供智能選牌參考 */
  prev: Pattern | null = null;
  onChange: (cards: Card[]) => void = () => {};

  constructor() {
    this.el = h('div.hand', { 'data-testid': 'hand', role: 'group', 'aria-label': '你的手牌' });
    this.el.addEventListener('pointerdown', this.down);
    this.el.addEventListener('pointermove', this.move);
    this.el.addEventListener('pointerup', this.up);
    this.el.addEventListener('pointercancel', this.cancel);
  }

  get selection(): Card[] {
    return this.cards.filter((c) => this.picked.has(c));
  }
  get list(): readonly Card[] {
    return this.cards;
  }

  select(cards: readonly Card[]): void {
    this.picked = new Set(cards);
    this.paint();
    this.onChange(this.selection);
  }

  rectOf(card: Card): DOMRect | undefined {
    return this.els.get(card)?.getBoundingClientRect();
  }

  /** 設定手牌；fresh 中的牌會以高亮抬起方式出現（底牌） */
  set(cards: readonly Card[], fresh: readonly Card[] = []): void {
    this.cards = sortDesc(cards);
    const keep = new Set(cards);
    for (const [c, el] of this.els) {
      if (!keep.has(c)) {
        el.remove();
        this.els.delete(c);
        this.picked.delete(c);
      }
    }
    for (const c of this.cards) {
      if (this.els.has(c)) continue;
      const el = cardEl(c, fresh.includes(c) ? 'fresh' : '');
      el.setAttribute('role', 'button');
      this.els.set(c, el);
      this.el.append(el);
      if (fresh.includes(c)) setTimeout(() => el.classList.remove('fresh'), 1600);
    }
    this.layout();
  }

  layout = (): void => {
    const rem = parseFloat(getComputedStyle(document.documentElement).fontSize);
    const w = parseFloat(getComputedStyle(this.el).getPropertyValue('--cw')) * rem;
    const n = this.cards.length;
    const room = this.el.clientWidth;
    this.gap = n > 1 ? Math.min(w * 0.62, (room - w) / (n - 1)) : 0;
    this.x0 = (room - (w + this.gap * (n - 1))) / 2;
    this.el.classList.toggle('tight', n > 1 && this.gap < w * 0.36);
    this.cards.forEach((c, i) => {
      const el = this.els.get(c)!;
      el.style.setProperty('--x', `${this.x0 + i * this.gap}px`);
      el.style.zIndex = String(i);
      this.el.append(el); // DOM 順序與視覺順序一致，方便輔助科技
    });
    this.paint();
  };

  /** 從牌堆飛入 */
  dealIn(card: Card, origin: DOMRect, ms: number): void {
    const el = this.els.get(card);
    if (!el) return;
    const r = el.getBoundingClientRect();
    el.animate([
      { translate: `${origin.left - r.left}px ${origin.top - r.top}px`, scale: '.6', rotate: '-24deg', opacity: 0.4 },
      { translate: '0 0', scale: '1', rotate: '0deg', opacity: 1 },
    ], { duration: ms, easing: 'cubic-bezier(.2,.8,.3,1)' });
  }

  private paint(range: ReadonlySet<Card> = new Set(), smart: ReadonlySet<Card> = new Set()): void {
    for (const [c, el] of this.els) {
      el.classList.toggle('up', this.picked.has(c));
      el.classList.toggle('ranged', range.has(c));
      el.classList.toggle('smart', smart.has(c));
      el.setAttribute('aria-pressed', String(this.picked.has(c)));
    }
  }

  private indexAt(clientX: number): number {
    const x = clientX - this.el.getBoundingClientRect().left - this.x0;
    return Math.max(0, Math.min(this.cards.length - 1, Math.floor(x / Math.max(1, this.gap))));
  }

  private range(): Card[] {
    const { from, to } = this.drag!;
    return this.cards.slice(Math.min(from, to), Math.max(from, to) + 1);
  }

  private down = (e: PointerEvent): void => {
    if (e.button !== 0 || !this.cards.length || !(e.target as Element).closest('.card')) return;
    e.preventDefault();
    this.el.setPointerCapture(e.pointerId);
    const i = this.indexAt(e.clientX);
    this.drag = { from: i, to: i, id: e.pointerId };
    this.paint(new Set(this.range()));
  };

  private move = (e: PointerEvent): void => {
    if (!this.drag || e.pointerId !== this.drag.id) return;
    const i = this.indexAt(e.clientX);
    if (i === this.drag.to) return;
    this.drag.to = i;
    const cards = this.range();
    const pick = cards.length > 1 ? smartPick(cards, this.prev) : null;
    this.paint(new Set(cards), new Set(pick?.pattern ? pick.cards : []));
  };

  private up = (e: PointerEvent): void => {
    if (!this.drag || e.pointerId !== this.drag.id) return;
    const cards = this.range();
    this.drag = null;
    if (cards.length === 1) {
      const c = cards[0]!;
      const on = !this.picked.has(c);
      if (on) this.picked.add(c);
      else this.picked.delete(c);
      sound(on ? 'select' : 'unselect');
    } else if (cards.every((c) => this.picked.has(c))) {
      cards.forEach((c) => this.picked.delete(c)); // 在已選的牌上再滑一次 = 取消
      sound('unselect');
    } else {
      cards.forEach((c) => this.picked.delete(c));
      smartPick(cards, this.prev).cards.forEach((c) => this.picked.add(c));
      sound('select');
    }
    this.paint();
    this.onChange(this.selection);
  };

  private cancel = (): void => {
    this.drag = null;
    this.paint();
  };
}
