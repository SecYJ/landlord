/** 全螢幕特效層：Canvas 粒子 + 少量 DOM 圖形。 */
import { h } from './dom.ts';

interface P {
  x: number; y: number; vx: number; vy: number; life: number; max: number; size: number; color: string;
  g: number; drag: number; rot: number; vr: number; kind: 0 | 1 | 2 | 3; // 圓光 / 紙片 / 花瓣 / 煙
}

const reduced = matchMedia('(prefers-reduced-motion: reduce)');

export class Effects {
  readonly el: HTMLElement;
  private cv: HTMLCanvasElement;
  private cx: CanvasRenderingContext2D;
  private ps: P[] = [];
  private raf = 0;
  private last = 0;
  private stage: HTMLElement;

  constructor(stage: HTMLElement) {
    this.stage = stage;
    this.cv = document.createElement('canvas');
    this.cx = this.cv.getContext('2d')!;
    this.el = h('div.fx', { 'aria-hidden': 'true' }, this.cv);
    addEventListener('resize', this.resize);
    this.resize();
  }

  destroy(): void {
    removeEventListener('resize', this.resize);
    cancelAnimationFrame(this.raf);
    this.el.remove();
  }

  private resize = (): void => {
    const d = Math.min(2, devicePixelRatio || 1);
    this.cv.width = innerWidth * d;
    this.cv.height = innerHeight * d;
    this.cx.setTransform(d, 0, 0, d, 0, 0);
  };

  private add(p: Partial<P> & Pick<P, 'x' | 'y' | 'color'>): void {
    if (this.ps.length > 1400) return;
    this.ps.push({ vx: 0, vy: 0, life: 0, max: 1, size: 4, g: 0, drag: 0.98, rot: Math.random() * 6, vr: (Math.random() - 0.5) * 8, kind: 0, ...p });
    if (!this.raf) {
      this.last = performance.now();
      this.raf = requestAnimationFrame(this.tick);
    }
  }

  private tick = (now: number): void => {
    const dt = Math.min(0.05, (now - this.last) / 1000);
    this.last = now;
    const c = this.cx;
    c.clearRect(0, 0, innerWidth, innerHeight);
    this.ps = this.ps.filter((p) => (p.life += dt) < p.max);
    for (const p of this.ps) {
      const k = Math.pow(p.drag, dt * 60);
      p.vx *= k;
      p.vy = p.vy * k + p.g * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.rot += p.vr * dt;
      const t = p.life / p.max;
      c.globalAlpha = t < 0.08 && p.kind !== 0 ? t / 0.08 : 1 - t * t;
      c.fillStyle = p.color;
      if (p.kind === 0) {
        c.globalCompositeOperation = 'lighter';
        c.beginPath();
        c.arc(p.x, p.y, p.size * (1 - t * 0.6), 0, 7);
        c.fill();
        c.globalCompositeOperation = 'source-over';
      } else if (p.kind === 3) {
        c.globalAlpha *= 0.32;
        c.beginPath();
        c.arc(p.x, p.y, p.size * (0.5 + t * 1.6), 0, 7);
        c.fill();
      } else {
        c.save();
        c.translate(p.x, p.y);
        c.rotate(p.rot);
        if (p.kind === 1) c.fillRect(-p.size / 2, (-p.size / 3) * Math.cos(p.life * 9), p.size, (p.size / 1.5) * Math.cos(p.life * 9));
        else {
          c.scale(1, 0.55 + 0.45 * Math.sin(p.life * 4));
          c.beginPath();
          c.moveTo(0, -p.size);
          c.bezierCurveTo(p.size, -p.size * 0.6, p.size * 0.7, p.size * 0.7, 0, p.size);
          c.bezierCurveTo(-p.size * 0.7, p.size * 0.7, -p.size, -p.size * 0.6, 0, -p.size);
          c.fill();
        }
        c.restore();
      }
    }
    c.globalAlpha = 1;
    if (this.ps.length) this.raf = requestAnimationFrame(this.tick);
    else {
      this.raf = 0;
      c.clearRect(0, 0, innerWidth, innerHeight);
    }
  };

  private get u(): number {
    return Math.min(innerWidth / 1280, innerHeight / 720);
  }

  shake(strength: 1 | 2 | 3): void {
    if (reduced.matches) return;
    const a = [0, 5, 13, 20][strength]! * this.u;
    const frames = Array.from({ length: 13 }, (_, i) => {
      const k = (1 - i / 12) * a;
      return { transform: `translate(${(Math.random() * 2 - 1) * k}px, ${(Math.random() * 2 - 1) * k}px) rotate(${(Math.random() * 2 - 1) * k * 0.04}deg)` };
    });
    frames.push({ transform: 'none' });
    this.stage.animate(frames, { duration: 220 + strength * 170, easing: 'linear' });
  }

  private flash(color: string, ms: number): void {
    const f = h('div.fx-flash', { style: `background:${color}` });
    this.el.append(f);
    f.animate([{ opacity: reduced.matches ? 0.25 : 0.85 }, { opacity: 0 }], { duration: ms, easing: 'ease-out' }).onfinish = () => f.remove();
  }

  /** 出牌落桌的小塵光 */
  puff(x: number, y: number, power = 1): void {
    const n = 8 + power * 6;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2;
      const v = (70 + Math.random() * 90) * this.u * (0.7 + power * 0.4);
      this.add({ x, y, vx: Math.cos(a) * v * 1.5, vy: Math.sin(a) * v * 0.7, color: '#ffe9b0', size: 2.4 * this.u, max: 0.45, drag: 0.93 });
    }
  }

  /** 牌型橫幅 */
  banner(text: string, kind: 'straight' | 'pairs' | 'plane' | 'bomb' | 'rocket' | 'spring' | 'plain', y = 0.44): void {
    const el = h(`div.fx-banner.k-${kind}`, { style: `top:${y * 100}%` }, h('i'), h('b', { 'data-text': text }, text));
    this.el.append(el);
    setTimeout(() => el.remove(), 1500);
  }

  /** 順子 / 連對：光沿著牌面掃過 */
  sweep(rect: DOMRect, gold: boolean): void {
    const n = 46;
    for (let i = 0; i < n; i++) {
      setTimeout(() => {
        const x = rect.left + (rect.width * i) / n;
        for (let k = 0; k < 2; k++) {
          this.add({
            x, y: rect.top + Math.random() * rect.height, vx: 90 * this.u, vy: (Math.random() - 0.65) * 150 * this.u,
            color: gold ? ['#ffd45e', '#fff3c4', '#ff9d3c'][i % 3]! : ['#7ce8d5', '#e4fff8', '#58b8ff'][i % 3]!,
            size: (2 + Math.random() * 3) * this.u, max: 0.7, g: 60,
          });
        }
      }, i * 7);
    }
  }

  plane(): void {
    const w = 330 * this.u;
    const el = h('div.fx-plane', {
      style: `width:${w}px`,
      html: `<svg viewBox="0 0 330 170"><path d="M40 96 C10 84 0 66 4 44 L52 72Z" fill="#c8362f" stroke="#2a1820" stroke-width="5" stroke-linejoin="round"/><path d="M38 84 C90 60 210 54 268 78 C294 88 296 112 268 120 C200 136 90 130 38 112Z" fill="#f2b33c" stroke="#2a1820" stroke-width="5"/><path d="M60 112 C120 128 210 128 276 112 C262 126 120 140 60 112Z" fill="#b8701c"/><path d="M110 60 L232 40 C244 38 246 52 234 54 L116 74Z M96 124 L232 130 C246 131 244 146 230 146 L100 140Z" fill="#c8362f" stroke="#2a1820" stroke-width="5" stroke-linejoin="round"/><path d="M136 66 L132 126 M200 52 L206 130" stroke="#2a1820" stroke-width="5"/><path d="M170 66 C176 44 212 44 216 68Z" fill="#bfe8f5" stroke="#2a1820" stroke-width="5"/><circle cx="286" cy="99" r="10" fill="#5b2f1d" stroke="#2a1820" stroke-width="4"/><g class="prop"><ellipse cx="298" cy="99" rx="6" ry="46" fill="#fff" opacity=".6" stroke="#2a1820" stroke-width="2"/></g><path d="M36 100 C20 112 14 122 16 136" stroke="#2a1820" stroke-width="3" fill="none"/><circle cx="16" cy="146" r="12" fill="#ff6a3c" stroke="#2a1820" stroke-width="4"/></svg>`,
    });
    this.el.append(el);
    const y = innerHeight * 0.3;
    const anim = el.animate([
      { transform: `translate(${-w}px, ${y + 70 * this.u}px) rotate(-7deg)` },
      { transform: `translate(${innerWidth * 0.45}px, ${y}px) rotate(-3deg) scale(1.12)`, offset: 0.5 },
      { transform: `translate(${innerWidth + w}px, ${y - 100 * this.u}px) rotate(-10deg)` },
    ], { duration: 1650, easing: 'cubic-bezier(.35,.1,.6,.95)' });
    const trail = setInterval(() => {
      const r = el.getBoundingClientRect();
      for (let i = 0; i < 3; i++) this.add({ x: r.left + 12 * this.u, y: r.top + r.height * 0.6 + Math.random() * 20 * this.u, vx: -60 * this.u, vy: (Math.random() - 0.5) * 40, color: '#fff', size: 14 * this.u, max: 0.9, kind: 3 });
      this.add({ x: r.left + 20 * this.u, y: r.top + r.height * 0.85, vx: -120, vy: 40, color: '#ffb84d', size: 3.5 * this.u, max: 0.6, g: 200 });
    }, 24);
    anim.onfinish = () => {
      clearInterval(trail);
      el.remove();
    };
  }

  explosion(x: number, y: number, scale = 1): void {
    const u = this.u * scale;
    this.flash('radial-gradient(circle at 50% 45%, #fff8d8, #ff9d2e 45%, #c62616)', 420);
    const ring = h('div.fx-ring', { style: `left:${x}px;top:${y}px` });
    this.el.append(ring);
    ring.animate([
      { transform: 'translate(-50%,-50%) scale(.1)', opacity: 1 }, { transform: `translate(-50%,-50%) scale(${7 * scale})`, opacity: 0 },
    ], { duration: 620, easing: 'cubic-bezier(.1,.7,.3,1)' }).onfinish = () => ring.remove();
    for (let i = 0; i < 150; i++) {
      const a = Math.random() * Math.PI * 2;
      const v = (180 + Math.random() * 780) * u;
      this.add({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, color: ['#fff3b0', '#ffc23d', '#ff7a1f', '#e63a1b'][i % 4]!, size: (3 + Math.random() * 8) * u, max: 0.5 + Math.random() * 0.8, drag: 0.92, g: 260 });
    }
    for (let i = 0; i < 26; i++) {
      const a = Math.random() * Math.PI * 2;
      this.add({ x, y, vx: Math.cos(a) * 190 * u, vy: Math.sin(a) * 150 * u - 50, color: '#3b2a2a', size: (30 + Math.random() * 34) * u, max: 1.3 + Math.random() * 0.5, drag: 0.94, kind: 3 });
    }
    this.shake(scale > 1 ? 3 : 2);
  }

  bomb(from: DOMRect, x: number, y: number): void {
    const s = 74 * this.u;
    const el = h('div.fx-bomb', {
      style: `width:${s}px`,
      html: '<svg viewBox="0 0 80 90"><circle cx="38" cy="54" r="31" fill="#2a2f45" stroke="#120d18" stroke-width="4"/><path d="M18 46 C20 34 30 28 38 28" stroke="#8b97c4" stroke-width="6" fill="none" stroke-linecap="round"/><rect x="30" y="16" width="17" height="12" rx="3" fill="#8b6a3c" stroke="#120d18" stroke-width="4"/><path d="M40 16 C42 4 56 4 60 12" stroke="#e9c17a" stroke-width="4" fill="none"/><path class="fuse" d="M60 2 L63 9 L71 9 L65 14 L68 22 L60 17 L53 22 L55 14 L49 9 L57 9Z" fill="#ffdc4a" stroke="#ff7a1f" stroke-width="2"/></svg>',
    });
    this.el.append(el);
    const x0 = from.left + from.width / 2 - s / 2;
    const y0 = from.top + from.height / 2 - s / 2;
    const x1 = x - s / 2;
    const y1 = y - s / 2;
    el.animate([
      { transform: `translate(${x0}px,${y0}px) scale(.5)` },
      { transform: `translate(${(x0 + x1) / 2}px,${Math.min(y0, y1) - 130 * this.u}px) rotate(240deg) scale(1.1)`, offset: 0.55 },
      { transform: `translate(${x1}px,${y1}px) rotate(420deg) scale(1.35)` },
    ], { duration: 250, easing: 'ease-in' }).onfinish = () => {
      el.remove();
      this.explosion(x, y);
    };
  }

  rocket(): void {
    const w = 120 * this.u;
    const x = innerWidth / 2;
    const el = h('div.fx-rocket', {
      style: `width:${w}px`,
      html: '<svg viewBox="0 0 120 230"><path d="M28 130 L6 178 L34 168Z M92 130 L114 178 L86 168Z" fill="#f2b33c" stroke="#2a1820" stroke-width="5" stroke-linejoin="round"/><path d="M60 6 C92 40 98 100 88 170 H32 C22 100 28 40 60 6Z" fill="#d8362f" stroke="#2a1820" stroke-width="5"/><path d="M60 6 C78 25 87 50 89 78 H31 C33 50 42 25 60 6Z" fill="#ffd45e" stroke="#2a1820" stroke-width="5"/><path d="M40 60 C38 90 38 130 42 164" stroke="#ff9b8a" stroke-width="7" fill="none" stroke-linecap="round"/><circle cx="60" cy="108" r="17" fill="#fff3c4" stroke="#2a1820" stroke-width="5"/><path d="M53 100 A11 11 0 1 0 68 114 A9 9 0 1 1 53 100Z" fill="#33508f"/><path d="M34 170 H86 L80 186 H40Z" fill="#7a2a22" stroke="#2a1820" stroke-width="5"/></svg>',
    });
    this.el.append(el);
    this.shake(1);
    const anim = el.animate([
      { transform: `translate(${x - w / 2}px, ${innerHeight}px)` },
      { transform: `translate(${x - w / 2}px, ${innerHeight * 0.62}px)`, offset: 0.35, easing: 'cubic-bezier(.6,0,.9,.4)' },
      { transform: `translate(${x - w / 2}px, ${-w * 2.4}px)` },
    ], { duration: 1080 });
    const trail = setInterval(() => {
      const r = el.getBoundingClientRect();
      for (let i = 0; i < 9; i++) this.add({ x: x + (Math.random() - 0.5) * w * 0.4, y: r.bottom - 18 * this.u, vx: (Math.random() - 0.5) * 160 * this.u, vy: (240 + Math.random() * 320) * this.u, color: ['#fff3b0', '#ffc23d', '#ff6a1f'][i % 3]!, size: (4 + Math.random() * 8) * this.u, max: 0.5 });
      this.add({ x, y: r.bottom, vx: (Math.random() - 0.5) * 60, vy: 60, color: '#d9cfc4', size: 26 * this.u, max: 1.1, kind: 3 });
    }, 16);
    anim.onfinish = () => {
      clearInterval(trail);
      el.remove();
      this.explosion(x, innerHeight * 0.3, 1.45);
      for (let k = 0; k < 4; k++) setTimeout(() => this.firework(innerWidth * (0.2 + Math.random() * 0.6), innerHeight * (0.14 + Math.random() * 0.3)), 180 + k * 190);
    };
  }

  firework(x: number, y: number): void {
    const colors = [['#ffd45e', '#fff3c4'], ['#7ce8d5', '#e4fff8'], ['#ff8a8a', '#ffe1d6'], ['#c9a2ff', '#f3e6ff']][Math.floor(Math.random() * 4)]!;
    for (let i = 0; i < 60; i++) {
      const a = (i / 60) * Math.PI * 2;
      const v = (i % 2 ? 300 : 210) * this.u;
      this.add({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, color: colors[i % 2]!, size: 3.6 * this.u, max: 1.1, drag: 0.95, g: 130 });
    }
  }

  confetti(): void {
    for (let i = 0; i < 150; i++) {
      const left = i % 2 === 0;
      this.add({
        x: left ? 0 : innerWidth, y: innerHeight * 0.75, vx: (left ? 1 : -1) * (250 + Math.random() * 800) * this.u, vy: -(420 + Math.random() * 760) * this.u,
        color: ['#ffd45e', '#e5432f', '#5fd0a4', '#6d8fe0', '#fff3dc'][i % 5]!, size: (8 + Math.random() * 7) * this.u, max: 2.2 + Math.random(), g: 780 * this.u, drag: 0.985, kind: 1,
      });
    }
  }

  spring(): void {
    this.flash('radial-gradient(circle, #fff6cf, #ffd45e88 60%, transparent)', 900);
    for (let i = 0; i < 170; i++) {
      setTimeout(() => this.add({
        x: Math.random() * innerWidth, y: -20, vx: (30 + Math.random() * 90) * this.u, vy: (90 + Math.random() * 130) * this.u,
        color: ['#ffd45e', '#ffb3c1', '#fff0b8', '#ff8fa6'][i % 4]!, size: (7 + Math.random() * 8) * this.u, max: 3.6, drag: 1, kind: 2,
      }), Math.random() * 1500);
    }
  }
}
