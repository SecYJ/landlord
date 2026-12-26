/** 牌面繪製：全部以 SVG 畫成，花色用路徑而不是字型，避免各平台字形不一。 */
import { isRed, rankOf, RANK_LABELS, RBJ, suitOf, type Card, BIG_JOKER, SMALL_JOKER, RA, RJ, RQ } from '../core/cards.ts';

/** 24×24 花色路徑：方塊、梅花、紅心、黑桃 */
const SUITS = [
  'M12 1.5 C14.5 5.500 17.500 9 21 12 C17.500 15 14.500 18.500 12 22.500 C9.500 18.500 6.500 15 3 12 C6.500 9 9.500 5.500 12 1.500Z',
  'M12 2 A5 5 0 0 1 16.300 9.500 A5 5 0 1 1 13.300 16 C13.500 18.500 14.500 20.500 16.500 22 H7.500 C9.500 20.500 10.500 18.500 10.700 16 A5 5 0 1 1 7.700 9.500 A5 5 0 0 1 12 2Z',
  'M12 21.500 C5 16 2 12.300 2 8.200 C2 4.900 4.500 2.700 7.300 2.700 C9.300 2.700 11 3.800 12 5.700 C13 3.800 14.700 2.700 16.700 2.700 C19.500 2.700 22 4.900 22 8.200 C22 12.300 19 16 12 21.500Z',
  'M12 1.800 C17.500 7 21.500 10.300 21.500 14.200 C21.500 17.200 19.300 19 17 19 C15.300 19 14 18.200 13.200 17 C13.400 19.200 14.500 21 16.300 22.200 H7.700 C9.500 21 10.600 19.200 10.800 17 C10 18.200 8.700 19 7 19 C4.700 19 2.500 17.200 2.500 14.200 C2.500 10.300 6.500 7 12 1.800Z',
];
const RED = '#c8202f';
const BLACK = '#1d2230';

const suit = (s: number, x: number, y: number, size: number, fill: string, extra = ''): string =>
  `<path d="${SUITS[s]}" transform="translate(${x} ${y}) scale(${size / 24})" fill="${fill}" ${extra}/>`;

/** J 摺扇、Q 牡丹、K 宮燈：三種原創徽記，取代傳統宮廷人物。 */
function emblem(r: number, red: boolean): string {
  const a = red ? RED : BLACK;
  const b = red ? '#f1a13a' : '#4a78b8';
  const c = red ? '#ffe3b0' : '#dbe9f8';
  if (r === RJ) {
    const ribs = [-60, -36, -12, 12, 36, 60];
    return `<g transform="translate(64 108)">${ribs.map((d, i) => `<path d="M0 0 L-9 -46 Q0 -53 9 -46Z" transform="rotate(${d})" fill="${i % 2 ? b : c}" stroke="${a}" stroke-width="2"/>`).join('')}<circle r="6" fill="${a}"/><circle r="2.200" fill="${c}"/><path d="M0 6 q5 8 -1 15" stroke="${a}" stroke-width="2.200" fill="none"/></g>`;
  }
  if (r === RQ) {
    const ring = (n: number, d: number, s: number, f: string): string => Array.from({ length: n }, (_, i) =>
      `<path d="M0 0 C${-s} ${-d * 0.5} ${-s * 0.9} ${-d} 0 ${-d} C${s * 0.9} ${-d} ${s} ${-d * 0.5} 0 0Z" transform="rotate(${(360 / n) * i})" fill="${f}" stroke="${a}" stroke-width="1.800"/>`).join('');
    return `<g transform="translate(64 90)"><path d="M-30 20 q-12 12 -4 20 q14 -2 16 -14Z M30 20 q12 12 4 20 q-14 -2 -16 -14Z" fill="#3f8f55" stroke="${a}" stroke-width="1.800"/>${ring(8, 32, 17, c)}${ring(7, 22, 12, b)}<circle r="7" fill="${a}"/><circle r="3" fill="#ffd45e"/></g>`;
  }
  return `<g transform="translate(64 88)"><path d="M0 -44 V-32" stroke="${a}" stroke-width="3"/><path d="M-15 -32 H15 L20 -24 H-20Z M-20 22 H20 L15 30 H-15Z" fill="${a}"/><path d="M-20 -24 H20 C32 -10 32 8 20 22 H-20 C-32 8 -32 -10 -20 -24Z" fill="${b}" stroke="${a}" stroke-width="2.400"/><path d="M-8 -24 C-14 -8 -14 8 -8 22 M8 -24 C14 -8 14 8 8 22" stroke="${a}" stroke-width="1.800" fill="none"/><path d="M-9 -7 H9 L12 1 L0 13 L-12 1Z" fill="#ffd45e" stroke="${a}" stroke-width="1.800"/><path d="M-8 30 V42 M0 30 V46 M8 30 V42" stroke="${a}" stroke-width="2.400"/></g>`;
}

/** 大王：日燈；小王：月燈 */
function jokerArt(big: boolean): string {
  const a = big ? '#c8202f' : '#2b3c66';
  if (big) {
    const rays = Array.from({ length: 12 }, (_, i) => `<path d="M-5 -25 Q0 -45 5 -25Z" transform="rotate(${i * 30})" fill="${i % 2 ? '#ffc93d' : '#f0662c'}" stroke="${a}" stroke-width="1.500"/>`).join('');
    return `<g transform="translate(62 86)">${rays}<circle r="25" fill="#ffd95e" stroke="${a}" stroke-width="2.600"/><path d="M-13 -5 q5 -7 10 0 M3 -5 q5 -7 10 0" stroke="${a}" stroke-width="2.800" fill="none" stroke-linecap="round"/><path d="M-12 5 Q0 20 12 5 Q0 11 -12 5Z" fill="${a}"/><circle cx="-16" cy="4" r="3.500" fill="#f2854a"/><circle cx="16" cy="4" r="3.500" fill="#f2854a"/></g>`;
  }
  return `<g transform="translate(62 86)"><circle r="37" fill="#dfe8f8" stroke="${a}" stroke-width="1.500" stroke-dasharray="2 5"/><path d="M10 -29 A29 29 0 1 0 26 14 A23 23 0 1 1 10 -29Z" fill="#8fa9d8" stroke="${a}" stroke-width="2.600" stroke-linejoin="round"/><path d="M-20 -3 q5 5 10 0 M-14 12 q7 5 12 -2" stroke="${a}" stroke-width="2.600" fill="none" stroke-linecap="round"/>${[[18, -10, 5], [26, -24, 3.500], [10, 4, 3]].map(([x, y, s]) => `<path d="M0 -${s} L${s! * 0.3} -${s! * 0.3} L${s} 0 L${s! * 0.3} ${s! * 0.3} L0 ${s} L-${s! * 0.3} ${s! * 0.3} L-${s} 0 L-${s! * 0.3} -${s! * 0.3}Z" transform="translate(${x} ${y})" fill="${a}"/>`).join('')}</g>`;
}

function faceSvg(card: Card): string {
  const r = rankOf(card);
  const frame = '<rect x="4" y="4" width="96" height="138" rx="7" fill="none" stroke="#d9c79c" stroke-width="1"/>';
  if (card === BIG_JOKER || card === SMALL_JOKER) {
    const big = card === BIG_JOKER;
    const col = big ? RED : '#2b3c66';
    const text = big ? '大王' : '小王';
    return `${frame}<g fill="${col}" font-family="var(--font-ui)" font-weight="900" font-size="21" text-anchor="middle"><text x="17" y="27">${text[0]}</text><text x="17" y="50">${text[1]}</text></g>${jokerArt(big)}`;
  }
  const s = suitOf(card);
  const red = isRed(card);
  const col = red ? RED : BLACK;
  const label = RANK_LABELS[r]!;
  const corner = label === '10'
    ? `<text x="3.500" y="33" textLength="31" lengthAdjust="spacingAndGlyphs">10</text>`
    : `<text x="19" y="33" text-anchor="middle">${label}</text>`;
  const center = r >= RJ && r < RA ? emblem(r, red) : `${suit(s, 36, 68, 58, col)}`;
  return `${frame}<g class="rank" fill="${col}" font-family="var(--font-card)" font-weight="700" font-size="36">${corner}</g>${suit(s, 8.500, 39, 21, col)}${center}`;
}

const cache = new Map<Card, string>();
export function cardFace(card: Card): string {
  let s = cache.get(card);
  if (!s) {
    s = `<svg viewBox="0 0 104 146" aria-hidden="true">${faceSvg(card)}</svg>`;
    cache.set(card, s);
  }
  return s;
}

export function cardEl(card: Card, cls = ''): HTMLDivElement {
  const el = document.createElement('div');
  el.className = `card ${rankOf(card) >= RBJ ? 'joker' : ''} ${cls}`;
  el.dataset.card = String(card);
  el.innerHTML = cardFace(card);
  return el;
}

const BACK = `<svg viewBox="0 0 104 146" aria-hidden="true"><rect x="5" y="5" width="94" height="136" rx="7" fill="none" stroke="#e9bf62" stroke-width="2"/><g fill="none" stroke="#e9bf62" stroke-opacity=".32" stroke-width="1.500">${Array.from({ length: 6 }, (_, y) => Array.from({ length: 4 }, (_, x) => `<path d="M${14 + x * 25} ${28 + y * 23} a12.500 12.500 0 0 1 25 0 M${18.500 + x * 25} ${28 + y * 23} a8 8 0 0 1 16 0"/>`).join('')).join('')}</g><g transform="translate(52 73)"><circle r="27" fill="#8e2530" stroke="#e9bf62" stroke-width="2.500"/><path d="M-11 -14 H11 C19 -5 19 6 11 15 H-11 C-19 6 -19 -5 -11 -14Z" fill="#f0a93a" stroke="#ffe3a0" stroke-width="1.500"/><path d="M-7 -19 H7 V-14 H-7Z M-7 15 H7 V20 H-7Z" fill="#ffe3a0"/><path d="M0 -14 V15 M-6 -14 C-10 -4 -10 6 -6 15 M6 -14 C10 -4 10 6 6 15" stroke="#8e2530" stroke-width="1.500" fill="none"/></g></svg>`;
export function cardBack(cls = ''): HTMLDivElement {
  const el = document.createElement('div');
  el.className = `card back ${cls}`;
  el.innerHTML = BACK;
  return el;
}
