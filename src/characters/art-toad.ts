import { blush, burst, dot, eye, g, INK, lin, line, oval, rad, shape, sparkle, spin, sweat, thinkDots, tint, type Mood, type Pen } from './kit.ts';

/** 金蟾員外 — 財主：大嘴金蟾、紫緞瓜棱帽、銅錢紋錦袍、整串玉算珠、金元寶。 */
export function toad(m: Mood, pen: Pen): string {
  const defs = rad(pen, 'skin', [[0, '#e8e06a'], [0.5, '#a9b83a'], [1, '#5b7324']])
    + lin(pen, 'belly', [[0, '#fff8d2'], [1, '#e2cf86']])
    + lin(pen, 'robe', [[0, '#b5428f'], [0.5, '#7f2570'], [1, '#43123f']])
    + lin(pen, 'hat', [[0, '#8d4bd0'], [1, '#43207a']])
    + lin(pen, 'gold', [[0, '#fff2a6'], [0.45, '#f7bf38'], [1, '#a8640f']])
    + rad(pen, 'jade', [[0, '#d8fff0'], [0.5, '#5fd0a4'], [1, '#1f7f60']]);

  const coin = (x: number, y: number, s: number): string => g(
    dot(0, 0, 17, 'none', 'stroke="#ffd76a" stroke-width="4"') + '<rect x="-5.5" y="-5.5" width="11" height="11" fill="none" stroke="#ffd76a" stroke-width="3.5"/>',
    `transform="translate(${x} ${y}) scale(${s})" opacity=".6"`);
  const body = shape('M10 440 C12 366 66 312 130 296 L270 296 C334 312 388 366 390 440Z', pen.url('robe'))
    + tint('M10 440 C12 384 44 340 84 318 C62 356 58 400 62 440Z', '#260822', 0.45)
    + coin(80, 372, 1) + coin(322, 372, 1) + coin(50, 420, 0.8) + coin(352, 424, 0.8) + coin(116, 414, 0.8)
    + shape('M140 300 C156 340 180 366 200 372 C220 366 244 340 260 300 L284 312 C268 372 232 404 200 410 C168 404 132 372 116 312Z', pen.url('gold'), 4.5)
    + shape('M142 302 C158 336 182 352 200 354 C218 352 242 336 258 302Z', pen.url('belly'), 4);
  const beads = Array.from({ length: 9 }, (_, i) => {
    const t = (i / 8) * Math.PI;
    return dot(200 - Math.cos(t) * 78, 322 + Math.sin(t) * 82, i === 4 ? 17 : 12, pen.url('jade'), `stroke="${INK}" stroke-width="3.5"`)
      + oval(196 - Math.cos(t) * 78, 317 + Math.sin(t) * 82, 4, 3, '#fff', 'opacity=".9"');
  }).join('');

  const eyeHump = (s: number): string => shape(`M${200 + s * 42} 128 C${200 + s * 42} 76 ${200 + s * 72} 54 ${200 + s * 102} 58 C${200 + s * 138} 64 ${200 + s * 152} 100 ${200 + s * 142} 142Z`, pen.url('skin'));
  const head = eyeHump(-1) + eyeHump(1)
    + shape('M200 112 C286 108 352 146 358 206 C362 264 296 304 200 304 C104 304 38 264 42 206 C48 146 114 108 200 112Z', pen.url('skin'))
    + shape('M58 236 C96 262 304 262 342 236 C332 280 276 302 200 302 C124 302 68 280 58 236Z', pen.url('belly'), 0)
    + tint('M42 206 C40 256 92 292 160 301 C96 278 70 246 66 200Z', '#42561a', 0.45)
    // 疣點
    + [[86, 176, 8], [106, 158, 5], [74, 198, 5], [312, 172, 8], [294, 156, 5], [328, 194, 6], [128, 140, 4], [270, 138, 4]]
      .map(([x, y, r]) => dot(x!, y!, r!, '#76882a', 'opacity=".75"') + dot(x! - r! * 0.3, y! - r! * 0.35, r! * 0.35, '#f4f3a8')).join('')
    + dot(188, 184, 4, INK) + dot(212, 184, 4, INK);

  const hat = shape('M136 116 C136 60 166 34 200 34 C234 34 264 60 264 116 C240 128 160 128 136 116Z', pen.url('hat'))
    + line('M200 36 L200 122 M172 44 C160 70 160 98 164 122 M228 44 C240 70 240 98 236 122', 3, '#2c1155')
    + tint('M150 108 C148 74 162 54 180 46 C168 66 166 90 168 114Z', '#d2a8ff', 0.5)
    + shape('M130 108 C160 124 240 124 270 108 L272 128 C240 144 160 144 128 128Z', pen.url('gold'), 4)
    + shape('M200 112 L212 124 L200 138 L188 124Z', '#ff5a4d', 3.5)
    + dot(200, 28, 12, '#ff5a4d', `stroke="${INK}" stroke-width="4"`) + oval(196, 24, 4, 3, '#fff', 'opacity=".9"');

  const o = { iris: '#ffb22e', irisDark: '#8a3c08', rx: 27, ry: 27, lidColor: '#b9c04a', lash: 6, pupil: 'bar' as const };
  const E = (l: Partial<Parameters<typeof eye>[4]>, r = l): string => eye(pen, 'l', 102, 100, { ...o, ...l }) + eye(pen, 'r', 298, 100, { ...o, ...r });
  const eyes = {
    idle: E({ lid: 0.34, look: [3, 5] }, { lid: 0.34, look: [-3, 5] }),
    happy: line('M76 108 Q102 72 128 108 M272 108 Q298 72 324 108', 8),
    shocked: [102, 298].map((x) => `<ellipse cx="${x}" cy="94" rx="34" ry="38" fill="#fff" stroke="${INK}" stroke-width="5"/>${dot(x, 98, 7, '#1a0f16')}`).join(''),
    thinking: E({ lid: 0.46, look: [9, 6] }, { lid: 0.3, look: [9, 4] }),
  }[m];
  const whisker = m === 'shocked'
    ? line('M176 200 C146 188 120 184 92 168 M224 200 C254 188 280 184 308 168', 7, '#3b2413')
    : line('M178 200 C150 192 130 204 120 226 C112 240 100 240 92 232 M222 200 C250 192 270 204 280 226 C288 240 300 240 308 232', 7, '#3b2413');
  const mouth = {
    idle: line('M72 220 C120 250 280 250 328 214', 6) + line('M322 204 Q332 210 334 222', 5),
    happy: shape('M70 216 C130 236 270 236 330 216 C322 278 264 296 200 296 C136 296 78 278 70 216Z', '#7f1d33', 5)
      + tint('M118 270 C150 252 250 252 282 270 C256 290 144 290 118 270Z', '#ff7f91') + shape('M224 230 L246 228 L245 246 L226 247Z', pen.url('gold'), 3),
    shocked: shape('M120 232 C140 214 260 214 280 232 C292 276 252 298 200 298 C148 298 108 276 120 232Z', '#7f1d33', 5) + oval(200, 282, 42, 12, '#ff7f91'),
    thinking: line('M84 232 C130 236 160 226 200 234 C240 242 280 232 316 224', 6),
  }[m];

  const ingot = (x: number, y: number, s: number, r = 0): string => g(
    shape('M-50 -10 C-40 4 -30 26 -26 34 L26 34 C30 26 40 4 50 -10 C34 -14 26 -8 20 0 L-20 0 C-26 -8 -34 -14 -50 -10Z', pen.url('gold'))
    + shape('M-22 0 C-20 -22 20 -22 22 0 C14 8 -14 8 -22 0Z', '#ffe680', 4) + tint('M-34 2 C-28 14 -24 24 -20 30 L-10 30 C-18 20 -22 10 -24 2Z', '#fffbd8', 0.8),
    `transform="translate(${x} ${y}) scale(${s}) rotate(${r})"`);
  const hand = (x: number, y: number, s = 1, r = 0): string => g(
    shape('M-40 40 C-46 8 -30 -10 -30 -26 C-30 -40 -12 -40 -10 -26 C-8 -42 12 -42 12 -26 C16 -40 34 -36 32 -20 C32 0 44 14 36 40Z', pen.url('skin'))
    + shape('M-46 36 L44 36 L50 78 L-52 78Z', pen.url('gold'), 4.5), `transform="translate(${x} ${y}) scale(${s}) rotate(${r})"`);
  const prop = {
    idle: g(ingot(312, 318, 1.05, -6), 'class="ch-prop"') + hand(312, 366, 0.95),
    happy: g(ingot(66, 276, 0.95, -18) + ingot(336, 268, 1.1, 14), 'class="ch-prop"') + hand(70, 330, 0.95, -8) + hand(334, 330, 0.95, 8),
    shocked: hand(84, 316, 0.95, -20) + hand(316, 316, 0.95, 20) + ingot(196, 414, 0.9, 160),
    thinking: hand(246, 318, 0.9, -24) + g(ingot(74, 398, 0.95, 6), 'class="ch-prop"'),
  }[m];
  const extra = {
    idle: '', happy: sparkle(44, 220, 1) + sparkle(362, 206, 1.2) + sparkle(326, 40, 0.9) + blush(84, 206, '#ff8a5c') + blush(316, 206, '#ff8a5c'),
    shocked: sweat(368, 150, 1.2) + sweat(30, 158, 1) + burst(200, 0, 0.8), thinking: thinkDots(324, 46),
  }[m];
  return `<defs>${defs}</defs>${g(body + beads, 'class="ch-body"')}${g(spin(head + eyes + hat + mouth + whisker, { idle: 0, happy: -4, shocked: 0, thinking: 5 }[m], 200, 290), 'class="ch-head"')}${prop}${extra}`;
}
