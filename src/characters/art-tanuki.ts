import { blush, burst, dot, eye, g, INK, lin, line, oval, rad, shape, shockEye, sparkle, spin, sweat, thinkDots, tint, type Mood, type Pen } from './kit.ts';

/** 狸小滑 — 無厘頭怪咖：狸、頭頂樹葉、芥黃補丁背心、紫條紋圍巾、會飄的葉子牌。 */
export function tanuki(m: Mood, pen: Pen): string {
  const defs = rad(pen, 'fur', [[0, '#d3a273'], [0.6, '#a87246'], [1, '#6f4427']])
    + rad(pen, 'cream', [[0, '#fff4dc'], [1, '#e7c79a']])
    + lin(pen, 'mask', [[0, '#5a3626'], [1, '#33201b']])
    + lin(pen, 'vest', [[0, '#f3bd3f'], [0.6, '#d18f1e'], [1, '#8f5a10']])
    + lin(pen, 'scarf', [[0, '#9a63d8'], [1, '#5b2f98']])
    + lin(pen, 'leaf', [[0, '#a7e05d'], [1, '#3f8f3a']]);

  const spike = m === 'shocked';
  const body = shape('M140 330 L146 262 L254 262 L260 330Z', '#8a5733', 4)
    + shape('M36 440 C40 366 88 322 144 308 L256 308 C312 322 360 366 364 440Z', pen.url('fur'))
    + shape('M66 440 C70 376 108 334 152 316 L172 440Z', pen.url('vest'), 4.5)
    + shape('M334 440 C330 376 292 334 248 316 L228 440Z', pen.url('vest'), 4.5)
    + shape('M154 318 C172 334 228 334 246 318 L230 440 L170 440Z', pen.url('cream'), 4)
    + shape('M88 386 L128 378 L134 416 L94 424Z', '#4aa3a0', 3.5)
    + line('M84 394 L94 392 M86 408 L96 406 M100 378 L102 388 M116 374 L118 384 M128 390 L140 388 M130 404 L142 402 M106 416 L108 428 M122 412 L124 424', 3, '#fff3d0')
    + dot(262, 372, 8, '#fff3d0', `stroke="${INK}" stroke-width="3.5"`) + dot(258, 410, 8, '#e0503f', `stroke="${INK}" stroke-width="3.5"`)
    + tint('M334 440 C330 390 308 350 276 330 C300 360 304 400 302 440Z', '#6b3f08', 0.35);

  const stripes = [0, 1, 2, 3, 4].map((i) => tint(`M${142 + i * 26} ${300 + Math.abs(2 - i) * -3} l14 0 l-2 38 l-14 0Z`, '#e9d4ff', 0.85)).join('');
  const clip = pen.id('scarfclip');
  const scarfPath = 'M122 292 C160 316 240 316 278 292 C290 306 288 326 274 334 C232 352 168 352 126 334 C112 326 110 306 122 292Z';
  const scarf = shape('M262 322 C288 338 300 372 290 412 L322 402 C328 362 312 326 284 308Z', pen.url('scarf'))
    + line('M284 352 L310 344 M292 380 L322 372', 7, '#e9d4ff')
    + shape(scarfPath, pen.url('scarf'))
    + `<clipPath id="${clip}"><path d="${scarfPath}"/></clipPath><g clip-path="url(#${clip})">${stripes}</g>`
    + line('M122 292 C160 316 240 316 278 292', 4.5);

  const ear = (s: number): string => g(
    shape('M-6 44 C-44 22 -50 -26 -26 -40 C6 -40 34 -6 36 26Z', pen.url('fur'))
    + shape('M-8 24 C-28 6 -30 -16 -20 -24 C0 -20 16 0 18 16Z', '#402620', 3), `transform="translate(${200 + s * 88} 96) scale(${-s} 1)"`);
  const headShape = spike
    ? 'M200 58 L222 40 L236 66 L264 52 L272 86 L304 84 L300 120 L332 136 L312 164 L336 196 L304 212 L308 246 L268 252 C244 290 156 290 132 252 L92 246 L96 212 L64 196 L88 164 L68 136 L100 120 L96 84 L128 86 L136 52 L164 66 L178 40Z'
    : 'M200 58 C268 56 310 98 316 156 C322 178 336 196 332 212 C318 214 312 220 304 236 C284 276 242 292 200 292 C158 292 116 276 96 236 C88 220 82 214 68 212 C64 196 78 178 84 156 C90 98 132 56 200 58Z';
  const head = ear(-1) + ear(1) + shape(headShape, pen.url('fur'))
    + tint('M200 60 C214 84 214 118 206 142 L194 142 C186 118 186 84 200 60Z', '#6f4427', 0.6)
    + tint('M132 252 C112 240 100 220 94 200 C120 226 150 236 170 238 C186 262 214 262 230 238 C250 236 280 226 306 200 C300 220 288 240 268 252 C240 288 160 288 132 252Z', pen.url('cream'), 1)
    // 深色眼罩
    + shape('M188 150 C176 120 130 118 108 146 C92 168 90 198 104 212 C132 216 176 200 188 176Z', pen.url('mask'), 3.5)
    + shape('M212 150 C224 120 270 118 292 146 C308 168 310 198 296 212 C268 216 224 200 212 176Z', pen.url('mask'), 3.5)
    + shape('M200 176 C232 176 254 198 250 226 C246 252 224 264 200 264 C176 264 154 252 150 226 C146 198 168 176 200 176Z', pen.url('cream'), 3.5)
    + shape('M180 188 C188 178 212 178 220 188 C222 202 210 210 200 212 C190 210 178 202 180 188Z', '#2b1a1c', 3)
    + oval(193, 189, 7, 4, '#fff', 'opacity=".75"')
    + line('M160 82 Q168 76 178 80 M222 80 Q232 76 240 82', 3, '#f0cda0');

  const o = { iris: '#f0a92f', irisDark: '#7a4208', rx: 21, ry: 24, lidColor: '#4a2c22' };
  const eyes = {
    idle: eye(pen, 'l', 146, 164, { ...o, look: [3, 1] }) + eye(pen, 'r', 254, 164, { ...o, lid: 0.38, look: [-3, 3] }),
    happy: line('M126 154 L160 166 L126 178', 7, '#fff0cf') + eye(pen, 'r', 254, 162, { ...o, rx: 23, ry: 26 }),
    shocked: shockEye(146, 162, 27, 31, 4) + shockEye(254, 162, 27, 31, 4),
    thinking: eye(pen, 'l', 146, 164, { ...o, look: [-2, -9] }) + eye(pen, 'r', 254, 164, { ...o, look: [-2, -9] }),
  }[m];
  const brow = {
    idle: line('M122 122 Q146 108 168 122', 7, '#fff0cf') + line('M234 130 Q256 122 282 134', 7, '#fff0cf'),
    happy: line('M120 124 Q144 112 166 128', 7, '#fff0cf') + line('M232 116 Q256 98 282 116', 7, '#fff0cf'),
    shocked: line('M118 112 Q140 96 164 108 M236 108 Q260 96 282 112', 7, '#fff0cf'),
    thinking: line('M122 126 Q146 122 170 134', 7, '#fff0cf') + line('M232 116 Q256 100 282 118', 7, '#fff0cf'),
  }[m];
  const mouth = {
    idle: line('M200 212 L200 222 M168 224 Q184 240 200 224 Q220 244 240 218', 5),
    happy: shape('M164 220 C184 232 216 232 238 218 C236 250 218 262 200 262 C182 262 168 248 164 220Z', '#8a2638', 4.5)
      + shape('M196 246 C206 236 228 240 226 256 C228 280 204 286 200 268Z', '#ff7f8e', 4) + line('M212 250 L213 268', 2.5, '#c9465a'),
    shocked: shape('M176 226 C176 212 224 212 224 226 C228 256 216 268 200 268 C184 268 172 256 176 226Z', '#7a1f30', 4.5) + oval(200, 256, 14, 8, '#ff7f8e'),
    thinking: line('M200 212 L200 220 M176 232 q8 -10 16 0 q8 10 16 0 q8 -10 16 0', 5),
  }[m];

  const leafD = 'M0 0 C-34 -10 -46 -44 -24 -72 C-10 -62 -4 -58 0 -46 C6 -60 16 -68 32 -72 C48 -40 34 -10 0 0Z';
  const leafTop = g(shape(leafD, pen.url('leaf'), 4) + line('M0 0 C-2 -18 -10 -38 -20 -56 M-4 -20 C8 -32 18 -46 26 -58', 3, '#2f6b2c')
    + line('M0 0 C2 8 -2 12 0 18', 4.5, '#3f6b2a'),
  `transform="translate(${spike ? 206 : 200} ${spike ? 22 : 62}) rotate(${{ idle: 6, happy: -16, shocked: 40, thinking: 62 }[m]})"`);

  const paw = (x: number, y: number, r: number): string => g(shape('M-30 22 C-38 -8 -20 -30 2 -30 C26 -30 40 -8 32 20 C24 40 -20 42 -30 22Z', '#4a2c22')
    + line('M-10 -22 L-8 -6 M10 -22 L9 -6', 3.5, '#8a5a40'), `transform="translate(${x} ${y}) rotate(${r})"`);
  const leafCard = (a: number, dx: number, dy: number, mark: string): string => g(
    `<rect x="-24" y="-68" width="48" height="66" rx="9" fill="#fff9e6" stroke="${INK}" stroke-width="4"/>`
    + g(tint(leafD, mark), 'transform="translate(0 -14) scale(.52)"'), `transform="translate(${dx} ${dy}) rotate(${a})"`);
  const cards = leafCard(-26, -14, 0, '#5bb04a') + leafCard(-2, 0, -4, '#e8803a') + leafCard(22, 14, 0, '#c93f4c');
  const prop = {
    idle: g(g(cards, 'class="ch-prop"') + paw(2, 14, 0), 'transform="translate(84 386)"'),
    happy: g(leafCard(-34, 44, 120, '#5bb04a') + leafCard(18, 356, 118, '#e8803a') + leafCard(44, 372, 232, '#c93f4c'), 'class="ch-prop"') + paw(66, 330, -24) + paw(338, 330, 24),
    shocked: g(leafCard(-60, 50, 330, '#5bb04a') + leafCard(70, 344, 338, '#e8803a') + leafCard(-150, 326, 420, '#c93f4c'), '') + paw(98, 300, -30) + paw(302, 300, 30),
    thinking: g(g(cards, 'class="ch-prop"') + paw(2, 14, 0), 'transform="translate(84 392)"') + paw(238, 296, -16),
  }[m];
  const extra = {
    idle: '', happy: sparkle(62, 50, 1) + sparkle(330, 36, 1.2, '#d9b8ff') + blush(118, 218, '#ff8f7a') + blush(284, 218, '#ff8f7a'),
    shocked: sweat(350, 150, 1.2) + burst(54, 70, 1.1), thinking: thinkDots(306, 66),
  }[m];
  return `<defs>${defs}</defs>${g(body, 'class="ch-body"')}${g(scarf)}${g(spin(head + eyes + brow + mouth + leafTop, { idle: 4, happy: -7, shocked: 0, thinking: -5 }[m], 200, 280), 'class="ch-head"')}${prop}${extra}`;
}
