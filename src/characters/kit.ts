/** 角色繪圖共用零件：描邊路徑、眼睛、漸層、情緒符號。所有座標以 400×440 畫布為準。 */
export type Mood = 'idle' | 'happy' | 'shocked' | 'thinking';
export const MOODS: readonly Mood[] = ['idle', 'happy', 'shocked', 'thinking'];

export const INK = '#2a1820';

export interface Pen {
  /** 產生此實例專用的 id，避免同頁多個 SVG 的漸層互相覆蓋 */
  id(name: string): string;
  url(name: string): string;
}

let serial = 0;
export function makePen(): Pen {
  const n = ++serial;
  return { id: (s) => `c${n}-${s}`, url: (s) => `url(#c${n}-${s})` };
}

export function lin(pen: Pen, name: string, stops: [number, string][], dir: [number, number, number, number] = [0, 0, 0, 1]): string {
  return `<linearGradient id="${pen.id(name)}" x1="${dir[0]}" y1="${dir[1]}" x2="${dir[2]}" y2="${dir[3]}">${stops
    .map(([o, c]) => `<stop offset="${o}" stop-color="${c}"/>`).join('')}</linearGradient>`;
}
export function rad(pen: Pen, name: string, stops: [number, string][], c: [number, number, number] = [0.4, 0.3, 0.8]): string {
  return `<radialGradient id="${pen.id(name)}" cx="${c[0]}" cy="${c[1]}" r="${c[2]}">${stops
    .map(([o, col]) => `<stop offset="${o}" stop-color="${col}"/>`).join('')}</radialGradient>`;
}

/** 有描邊的填色路徑 */
export const shape = (d: string, fill: string, w = 4.5, extra = ''): string =>
  `<path d="${d}" fill="${fill}" stroke="${INK}" stroke-width="${w}" stroke-linejoin="round" stroke-linecap="round" ${extra}/>`;
/** 無描邊色塊（陰影、亮部） */
export const tint = (d: string, fill: string, opacity = 1): string => `<path d="${d}" fill="${fill}" opacity="${opacity}"/>`;
/** 線條 */
export const line = (d: string, w = 4, color = INK, extra = ''): string =>
  `<path d="${d}" fill="none" stroke="${color}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round" ${extra}/>`;
export const dot = (x: number, y: number, r: number, fill: string, extra = ''): string =>
  `<circle cx="${x}" cy="${y}" r="${r}" fill="${fill}" ${extra}/>`;
export const oval = (x: number, y: number, rx: number, ry: number, fill: string, extra = ''): string =>
  `<ellipse cx="${x}" cy="${y}" rx="${rx}" ry="${ry}" fill="${fill}" ${extra}/>`;
export const g = (inner: string, attrs = ''): string => `<g ${attrs}>${inner}</g>`;
export const spin = (inner: string, deg: number, x: number, y: number): string => g(inner, `transform="rotate(${deg} ${x} ${y})"`);

export interface EyeOpts {
  iris: string;
  irisDark: string;
  rx?: number;
  ry?: number;
  /** 視線偏移 */
  look?: [number, number];
  /** 上眼瞼下壓比例 0..1 */
  lid?: number;
  lidColor?: string;
  lash?: number;
  /** 眼尾上揚角度 */
  tilt?: number;
  pupil?: 'round' | 'slit' | 'bar';
}

/** 一隻完整的眼睛：眼白、虹膜漸層、瞳孔、雙高光、上睫毛線。 */
export function eye(pen: Pen, key: string, x: number, y: number, o: EyeOpts): string {
  const rx = o.rx ?? 19;
  const ry = o.ry ?? 23;
  const [lx, ly] = o.look ?? [0, 0];
  const ir = Math.min(rx, ry) * 0.82;
  const clip = pen.id(`eye-${key}`);
  const pupil = o.pupil === 'slit'
    ? oval(x + lx, y + ly, ir * 0.26, ir * 0.72, '#150c14')
    : o.pupil === 'bar'
      ? oval(x + lx, y + ly, ir * 0.72, ir * 0.3, '#150c14')
      : dot(x + lx, y + ly, ir * 0.5, '#150c14');
  const lidH = ry * 2 * (o.lid ?? 0);
  return spin(
    `<clipPath id="${clip}"><ellipse cx="${x}" cy="${y}" rx="${rx}" ry="${ry}"/></clipPath>`
    + `<g clip-path="url(#${clip})">`
    + oval(x, y, rx, ry, '#fffdf8')
    + oval(x, y - ry * 0.72, rx * 1.1, ry * 0.5, '#8d7f9c', 'opacity=".35"')
    + dot(x + lx, y + ly, ir, o.irisDark)
    + dot(x + lx, y + ly + ir * 0.18, ir * 0.8, o.iris)
    + pupil
    + dot(x + lx - ir * 0.34, y + ly - ir * 0.4, ir * 0.27, '#fff')
    + dot(x + lx + ir * 0.36, y + ly + ir * 0.38, ir * 0.13, '#fff', 'opacity=".85"')
    + (lidH > 0 ? `<rect x="${x - rx - 2}" y="${y - ry - 2}" width="${rx * 2 + 4}" height="${lidH + 2}" fill="${o.lidColor ?? '#ccc'}"/>`
      + line(`M${x - rx} ${y - ry + lidH} L${x + rx} ${y - ry + lidH}`, 4.5) : '')
    + `<rect class="ch-lid" x="${x - rx - 2}" y="${y - ry - 2}" width="${rx * 2 + 4}" height="${ry * 2 + 4}" fill="${o.lidColor ?? '#ccc'}"/>`
    + '</g>'
    + `<ellipse cx="${x}" cy="${y}" rx="${rx}" ry="${ry}" fill="none" stroke="${INK}" stroke-width="3"/>`
    + line(`M${x - rx} ${y - ry * 0.35} Q${x} ${y - ry * 1.45} ${x + rx} ${y - ry * 0.35}`, o.lash ?? 5.5),
    o.tilt ?? 0, x, y,
  );
}

/** 開心瞇眼 */
export const smileEye = (x: number, y: number, w = 20, h = 15, sw = 6.5): string =>
  line(`M${x - w} ${y + h * 0.4} Q${x} ${y - h} ${x + w} ${y + h * 0.4}`, sw);

/** 震驚的白眼小瞳 */
export const shockEye = (x: number, y: number, rx = 24, ry = 28, pr = 6): string =>
  `<ellipse cx="${x}" cy="${y}" rx="${rx}" ry="${ry}" fill="#fff" stroke="${INK}" stroke-width="4.5"/>`
  + dot(x, y + 2, pr, '#1a0f16') + dot(x - pr * 0.35, y, pr * 0.35, '#fff');

export const blush = (x: number, y: number, color: string, rx = 19, ry = 10): string =>
  oval(x, y, rx, ry, color, 'opacity=".5"');

export const sweat = (x: number, y: number, s = 1): string =>
  g(`<path d="M0 -17 C9 -4 12 3 12 9 A12 12 0 0 1 -12 9 C-12 3 -9 -4 0 -17Z" fill="#9fe0ff" stroke="#2f7fb0" stroke-width="3"/><path d="M-5 9 A6 6 0 0 0 0 15" fill="none" stroke="#fff" stroke-width="3" stroke-linecap="round"/>`,
    `transform="translate(${x} ${y}) scale(${s})" class="ch-sweat"`);

export const sparkle = (x: number, y: number, s = 1, color = '#ffe27a'): string =>
  g(`<path d="M0 -20 C2 -6 6 -2 20 0 C6 2 2 6 0 20 C-2 6 -6 2 -20 0 C-6 -2 -2 -6 0 -20Z" fill="${color}" stroke="#fff" stroke-width="1.5"/>`,
    `transform="translate(${x} ${y}) scale(${s})"`).replace('<g ', '<g class="ch-spark" ');

export const thinkDots = (x: number, y: number): string =>
  g([0, 1, 2].map((i) => `<circle class="ch-dot ch-dot${i}" cx="${x + i * 21}" cy="${y - i * 9}" r="${6 + i * 2.2}" fill="#fff8e6" stroke="${INK}" stroke-width="3"/>`).join(''));

export const burst = (x: number, y: number, s = 1): string =>
  g(line('M-30 0 L-12 0 M-22 -22 L-10 -10 M0 -32 L0 -14 M22 -22 L10 -10 M30 0 L12 0', 6, '#ffdf59'),
    `transform="translate(${x} ${y}) scale(${s})"`);
