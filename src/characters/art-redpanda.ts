import { blush, burst, dot, eye, g, INK, lin, line, oval, rad, shape, shockEye, smileEye, sparkle, spin, sweat, thinkDots, tint, type Mood, type Pen } from './kit.ts';

/** 阿焰 — 熱血少俠：小熊貓、青綠盤扣武術短褂、飄帶頭巾、纏手繃帶。 */
export function redpanda(m: Mood, pen: Pen): string {
  const defs = rad(pen, 'fur', [[0, '#ff9a4a'], [0.55, '#e2632a'], [1, '#a93a1b']])
    + lin(pen, 'cream', [[0, '#fffaf0'], [1, '#f1d7b8']])
    + lin(pen, 'coat', [[0, '#2fc2ad'], [0.55, '#13877f'], [1, '#0a4c50']])
    + lin(pen, 'band', [[0, '#fff3c4'], [1, '#f0b93a']])
    + lin(pen, 'dark', [[0, '#5d2c22'], [1, '#2f1717']]);

  // 大尾巴
  const tail = shape('M312 440 C396 420 410 330 372 270 C356 244 326 250 326 278 C328 322 316 372 268 410Z', pen.url('fur'))
    + tint('M384 296 C392 316 394 336 390 356 L330 340 C334 322 334 308 332 294Z', '#7d2c1b', 0.75)
    + tint('M382 386 C372 404 358 420 340 430 L296 392 C310 380 320 366 326 352Z', '#7d2c1b', 0.75)
    + line('M312 440 C396 420 410 330 372 270 C356 244 326 250 326 278 C328 322 316 372 268 410', 4.5);

  const body = shape('M146 326 L150 262 L250 262 L254 326Z', '#8f3118', 4)
    + shape('M52 440 C54 366 100 322 150 306 L250 306 C300 322 346 366 348 440Z', pen.url('dark'))
    + shape('M84 440 C86 380 112 334 152 312 L200 344 L248 312 C288 334 314 380 316 440Z', pen.url('coat'))
    + tint('M84 440 C86 392 104 356 128 332 C116 366 116 404 120 440Z', '#063338', 0.45)
    + shape('M150 308 C164 334 184 348 200 352 C216 348 236 334 250 308 L262 320 C250 350 224 372 200 376 C176 372 150 350 138 320Z', '#f6e7c8', 4)
    + line('M200 376 L200 440', 4.5)
    + [394, 424].map((y) => line(`M176 ${y} C186 ${y - 9} 192 ${y + 6} 200 ${y} C208 ${y + 6} 214 ${y - 9} 224 ${y}`, 5, '#f6e7c8') + dot(200, y, 6, '#ffd15a', `stroke="${INK}" stroke-width="3"`)).join('')
    // 火雲繡
    + g(line('M106 424 C100 404 118 398 118 384 C130 396 138 408 128 424 M276 424 C270 404 288 398 288 384 C300 396 308 408 298 424', 4.5, '#ffd15a'), 'opacity=".8"');

  const ear = (s: number): string => g(
    shape('M-40 40 C-54 0 -40 -42 -14 -54 C16 -44 40 -12 40 26Z', pen.url('cream'))
    + shape('M-20 28 C-30 2 -22 -22 -10 -32 C8 -24 20 -4 20 16Z', pen.url('dark'), 3.5)
    + line('M-12 -44 L-16 -58 M0 -42 L4 -56', 4, INK), `transform="translate(${200 + s * 92} 92) scale(${-s} 1)"`);

  const face = shape('M200 56 C276 54 322 100 322 164 C322 196 340 206 344 222 C324 222 316 232 304 246 C282 278 240 292 200 292 C160 292 118 278 96 246 C84 232 76 222 56 222 C60 206 78 196 78 164 C78 100 124 54 200 56Z', pen.url('fur'))
    // 臉頰白斑與淚痕
    + tint('M92 238 C84 206 96 182 126 178 C152 178 160 206 152 230 C146 250 118 258 100 248Z', pen.url('cream'), 1)
    + tint('M308 238 C316 206 304 182 274 178 C248 178 240 206 248 230 C254 250 282 258 300 248Z', pen.url('cream'), 1)
    + tint('M122 132 C130 116 160 114 172 130 C160 128 140 130 128 142Z', '#fffaf0', 0.95)
    + tint('M278 132 C270 116 240 114 228 130 C240 128 260 130 272 142Z', '#fffaf0', 0.95)
    + tint('M136 190 C128 214 120 236 126 262 C140 268 150 268 156 262 C146 238 152 212 160 192Z', '#8f3118', 0.9)
    + tint('M264 190 C272 214 280 236 274 262 C260 268 250 268 244 262 C254 238 248 212 240 192Z', '#8f3118', 0.9)
    + shape('M200 192 C232 192 250 210 246 236 C242 262 222 274 200 274 C178 274 158 262 154 236 C150 210 168 192 200 192Z', pen.url('cream'), 3.5)
    + shape('M182 200 C190 192 210 192 218 200 C220 212 210 220 200 222 C190 220 180 212 182 200Z', '#2a1418', 3)
    + oval(194, 201, 6, 3.5, '#fff', 'opacity=".8"');

  const swing = { idle: 0, happy: -14, shocked: -34, thinking: 8 }[m];
  const band = g(shape('M304 118 C340 112 362 126 388 112 C380 136 352 146 318 138Z', pen.url('band'), 4)
      + shape('M306 126 C338 138 350 158 378 162 C360 178 330 168 304 142Z', pen.url('band'), 4), `transform="rotate(${swing} 306 128)" class="ch-prop"`)
    + shape('M82 128 C120 92 280 92 318 128 L320 152 C280 118 120 118 80 152Z', pen.url('band'))
    + dot(200, 112, 15, '#e5432f', `stroke="${INK}" stroke-width="4"`)
    + tint('M200 100 C208 108 207 114 204 121 C202 116 200 114 198 112 C194 116 194 119 196 122 C189 116 192 108 200 100Z', '#ffe27a')
    + line('M112 124 C150 108 250 108 288 124', 2.5, '#fffbe6');

  const o = { iris: '#38cdb4', irisDark: '#085a58', rx: 21, ry: 24, lidColor: '#d85d2a', lash: 7 };
  const eyes = {
    idle: eye(pen, 'l', 148, 168, { ...o, tilt: 6 }) + eye(pen, 'r', 252, 168, { ...o, tilt: -6 }),
    happy: smileEye(148, 170, 23, 20, 7.5) + smileEye(252, 170, 23, 20, 7.5),
    shocked: shockEye(148, 168, 27, 31, 6) + shockEye(252, 168, 27, 31, 6),
    thinking: eye(pen, 'l', 148, 168, { ...o, lid: 0.22, look: [8, -3] }) + eye(pen, 'r', 252, 168, { ...o, lid: 0.22, look: [8, -3] }),
  }[m];
  const brow = {
    idle: line('M120 136 L170 148 M280 136 L230 148', 9, '#5d1f12'),
    happy: line('M120 140 Q144 124 168 140 M280 140 Q256 124 232 140', 9, '#5d1f12'),
    shocked: line('M116 132 Q142 118 166 130 M284 132 Q258 118 234 130', 8, '#5d1f12'),
    thinking: line('M120 144 L170 146 M282 128 Q256 124 232 142', 9, '#5d1f12'),
  }[m];
  const mouth = {
    idle: line('M200 222 L200 230 M172 234 Q200 252 230 230', 5) + shape('M216 240 L226 234 L225 249Z', '#fff', 3),
    happy: shape('M160 226 C184 236 216 236 240 226 C240 260 222 278 200 278 C178 278 160 260 160 226Z', '#8a1f2c', 4.5)
      + shape('M168 230 L180 232 L176 246Z M232 230 L220 232 L224 246Z', '#fff', 3) + oval(200, 265, 19, 9, '#ff7a80'),
    shocked: shape('M178 236 C178 224 222 224 222 236 L228 272 C226 286 174 286 172 272Z', '#7a1f2c', 4.5) + shape('M180 236 L192 235 L187 246Z M220 236 L208 235 L213 246Z', '#fff', 3),
    thinking: line('M200 222 L200 229 M180 242 Q202 230 226 240', 5),
  }[m];

  const fist = (x: number, y: number, s: number, r = 0): string => g(
    shape('M-34 88 C-40 50 -34 30 -26 20 L30 20 C36 40 36 62 34 88Z', '#fff3dc')
    + line('M-34 40 L34 50 M-36 58 L36 68 M-34 76 L34 84', 4, '#c9a877')
    + shape('M-36 18 C-44 -12 -28 -34 0 -34 C30 -34 44 -12 36 16 C26 32 -24 34 -36 18Z', pen.url('dark'))
    + line('M-16 -30 L-14 -8 M2 -33 L2 -9 M20 -29 L18 -8', 4, '#9a5a48') + line('M-30 2 Q-6 12 14 2', 4, '#9a5a48'),
    `transform="translate(${x} ${y}) scale(${s}) rotate(${r})"`);
  const prop = {
    idle: fist(92, 352, 1, 10),
    happy: fist(62, 214, 1.12, -10) + burst(62, 162, 1),
    shocked: fist(104, 372, 0.9, -34) + fist(296, 372, 0.9, 34),
    thinking: fist(228, 334, 0.95, -20),
  }[m];
  const extra = {
    idle: '', happy: sparkle(332, 62, 1.2) + blush(116, 214, '#ff7b5c') + blush(284, 214, '#ff7b5c'),
    shocked: sweat(76, 112, 1.2) + burst(334, 60, 1), thinking: thinkDots(304, 60),
  }[m];
  return `<defs>${defs}</defs>${tail}${g(body, 'class="ch-body"')}${g(spin(ear(-1) + ear(1) + face + eyes + band + brow + mouth, { idle: -3, happy: 5, shocked: 0, thinking: 6 }[m], 200, 280), 'class="ch-head"')}${prop}${extra}`;
}
