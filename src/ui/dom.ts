type Child = Node | string | number | null | undefined | false;
type Attrs = Record<string, unknown>;

/** 極簡 DOM 建構器：h('button.primary', { onclick }, '出牌') */
export function h<K extends string>(spec: K, attrs?: Attrs | null, ...children: (Child | Child[])[]): HTMLElement {
  const [tag, ...classes] = spec.split('.');
  const el = document.createElement(tag || 'div');
  if (classes.length) el.className = classes.join(' ');
  for (const [k, v] of Object.entries(attrs ?? {})) {
    if (v === undefined || v === null || v === false) continue;
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v as EventListener);
    else if (k === 'html') el.innerHTML = String(v);
    else if (k === 'style') el.setAttribute('style', String(v));
    else el.setAttribute(k, v === true ? '' : String(v));
  }
  for (const c of children.flat()) if (c !== null && c !== undefined && c !== false) el.append(c instanceof Node ? c : String(c));
  return el;
}

export const fmt = (n: number): string => {
  const a = Math.abs(n);
  if (a >= 1e8) return `${trim(n / 1e8)}億`;
  if (a >= 1e5) return `${trim(n / 1e4)}萬`;
  return n.toLocaleString('en-US');
};
const trim = (n: number): string => (Math.trunc(n * 10) / 10).toString();

/** 共用圖示（SVG，不用 emoji 以確保各平台一致） */
const ICONS = {
  bean: '<path d="M12 2.5c5.5 0 9.5 3.9 9.5 9.5s-4 9.5-9.5 9.5S2.5 17.6 2.5 12 6.500 2.500 12 2.500Z" fill="#f6bd3c" stroke="#8d5410" stroke-width="1.6"/><path d="M12 6.200c3.300 0 5.800 2.400 5.800 5.800s-2.500 5.800-5.800 5.800S6.200 15.400 6.200 12 8.700 6.200 12 6.200Z" fill="#ffdf80" stroke="#c07c1c" stroke-width="1.200"/><path d="M12 8.300c-2.300 1.500-2.300 5.900 0 7.400 2.300-1.500 2.300-5.900 0-7.400Z" fill="#c9502c"/>',
  back: '<path d="M14.500 5 7.500 12l7 7" fill="none" stroke="currentColor" stroke-width="2.800" stroke-linecap="round" stroke-linejoin="round"/>',
  gear: '<path d="M4 7h9M17 7h3M4 12h3M11 12h9M4 17h7M15 17h5" fill="none" stroke="currentColor" stroke-width="2.200" stroke-linecap="round"/><circle cx="15" cy="7" r="2.200" fill="none" stroke="currentColor" stroke-width="2"/><circle cx="9" cy="12" r="2.200" fill="none" stroke="currentColor" stroke-width="2"/><circle cx="13" cy="17" r="2.200" fill="none" stroke="currentColor" stroke-width="2"/>',
  counter: '<rect x="3.500" y="5" width="17" height="14" rx="2.500" fill="none" stroke="currentColor" stroke-width="2"/><path d="M9.200 5v14M14.800 5v14M3.500 11h17" stroke="currentColor" stroke-width="1.800"/>',
  auto: '<path d="M5 13a7 7 0 0 1 12-5l2 2M19 11a7 7 0 0 1-12 5l-2-2" fill="none" stroke="currentColor" stroke-width="2.200" stroke-linecap="round"/><path d="M19.500 5.500V10H15M4.500 18.500V14H9" fill="none" stroke="currentColor" stroke-width="2.200" stroke-linecap="round" stroke-linejoin="round"/>',
  book: '<path d="M4 5.500C7 4 10 4.300 12 6c2-1.700 5-2 8-.500V18.500c-3-1.500-6-1.200-8 .5-2-1.700-5-2-8-.500ZM12 6v13" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/>',
  lock: '<rect x="5" y="10.500" width="14" height="9.500" rx="2.500" fill="currentColor"/><path d="M8 10.500V8a4 4 0 0 1 8 0v2.500" fill="none" stroke="currentColor" stroke-width="2.400"/>',
  crown: '<path d="M3 8.500 7.500 12 12 5l4.500 7L21 8.500 19 18.500H5Z" fill="#ffd45e" stroke="#7a4410" stroke-width="1.500" stroke-linejoin="round"/>',
  star: '<path d="m12 3 2.700 5.800 6.300.800-4.600 4.300 1.200 6.200L12 17l-5.600 3.100 1.200-6.200L3 9.600l6.300-.800Z" fill="currentColor"/>',
};
export type IconName = keyof typeof ICONS;
export function icon(name: IconName, cls = ''): HTMLElement {
  const s = document.createElement('span');
  s.className = `icon ${cls}`;
  s.setAttribute('aria-hidden', 'true');
  s.innerHTML = `<svg viewBox="0 0 24 24">${ICONS[name]}</svg>`;
  return s;
}
