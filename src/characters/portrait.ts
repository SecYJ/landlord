/**
 * 立繪元件 + 無痛替換素材接口。
 *
 * 只要 assets/characters/{id}/{mood}.png（或 .webp）存在就優先使用；
 * 是否存在由 manifest 告知，不會對缺少的檔案發出請求，因此主控台不會出現 404。
 * 缺少某個表情時依序退回：該角色自訂的 idle → 內建 SVG。
 */
import bakedManifest from 'virtual:character-manifest';
import { CHARACTERS, type CharacterId } from './index.ts';
import { makePen, type Mood } from './kit.ts';

export type Manifest = Record<string, Partial<Record<Mood, string>>>;

let manifest: Manifest = bakedManifest;
const broken = new Set<string>();

/** 透過 http 開啟時讀取最新清單，讓打包後才放進去的圖片也能生效。 */
export async function loadManifest(): Promise<void> {
  if (!location.protocol.startsWith('http')) return;
  try {
    const res = await fetch('./assets/characters/manifest.json', { cache: 'no-store' });
    if (res.ok) manifest = (await res.json()) as Manifest;
  } catch {
    // 靜態伺服器沒有清單時，沿用打包時的版本
  }
}

export function customArt(id: CharacterId, mood: Mood): string | null {
  const own = manifest[id];
  const file = own?.[mood] ?? own?.idle;
  if (!file) return null;
  const url = `./assets/characters/${id}/${file}`;
  return broken.has(url) ? null : url;
}

export class Portrait {
  readonly el: HTMLDivElement;
  private mood: Mood = 'idle';
  private timer = 0;
  private id: CharacterId;

  constructor(id: CharacterId, cls = '') {
    this.id = id;
    this.el = document.createElement('div');
    this.el.className = `portrait ${cls}`;
    this.render();
  }

  get character(): CharacterId {
    return this.id;
  }

  setCharacter(id: CharacterId): void {
    this.id = id;
    this.mood = 'idle';
    this.render();
  }

  /** ms 為 0 時持續保持；否則時間到回到常態。 */
  setMood(mood: Mood, ms = 0): void {
    clearTimeout(this.timer);
    if (mood !== this.mood) {
      this.mood = mood;
      this.render();
      this.el.classList.remove('mood-pop', 'mood-shake', 'mood-bounce');
      void this.el.offsetWidth;
      this.el.classList.add(mood === 'shocked' ? 'mood-shake' : mood === 'happy' ? 'mood-bounce' : 'mood-pop');
    }
    if (ms) this.timer = window.setTimeout(() => this.setMood('idle'), ms);
  }

  private render(): void {
    const c = CHARACTERS[this.id];
    this.el.style.setProperty('--glow', c.glow);
    this.el.style.setProperty('--tone', c.color);
    this.el.dataset.mood = this.mood;
    this.el.dataset.character = this.id;
    const url = customArt(this.id, this.mood);
    if (url) {
      const img = new Image();
      img.alt = c.name;
      img.draggable = false;
      img.className = 'portrait-img';
      img.onerror = () => {
        broken.add(url);
        this.render();
      };
      img.src = url;
      this.el.replaceChildren(img);
      return;
    }
    this.el.innerHTML = `<svg viewBox="-6 -34 412 474" role="img" aria-label="${c.name}" class="portrait-svg">${c.draw(this.mood, makePen())}</svg>`;
  }
}
