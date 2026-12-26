import { blush, burst, dot, eye, g, INK, lin, line, oval, rad, shape, shockEye, smileEye, sparkle, spin, sweat, thinkDots, tint, type Mood, type Pen } from './kit.ts';

/** 兔小禾 — 俏皮農家妹：奶茶色垂耳兔、寬簷草帽與三葉草、靛染格紋衫、一根大胡蘿蔔。 */
export function rabbit(m: Mood, pen: Pen): string {
  const defs = rad(pen, 'fur', [[0, '#fffaf2'], [0.6, '#f6dfc6'], [1, '#d3a988']])
    + lin(pen, 'inner', [[0, '#ffb9b4'], [1, '#e98791']])
    + lin(pen, 'straw', [[0, '#ffe9a3'], [0.6, '#ebbd58'], [1, '#b67e26']])
    + lin(pen, 'dress', [[0, '#5fae62'], [1, '#2a6b45']])
    + lin(pen, 'carrot', [[0, '#ffab4d'], [1, '#e2601c']])
    + lin(pen, 'hair', [[0, '#c98659'], [1, '#8a4d30']])
    + `<pattern id="${pen.id('check')}" width="30" height="30" patternUnits="userSpaceOnUse"><rect width="30" height="30" fill="#f4f8ff"/><rect width="15" height="30" fill="#7ea3e0" opacity=".55"/><rect width="30" height="15" fill="#7ea3e0" opacity=".55"/></pattern>`;

  const body = shape('M158 330 L162 270 L238 270 L242 330Z', '#dcb495', 4)
    + shape('M62 440 C64 372 104 328 152 312 L248 312 C296 328 336 372 338 440Z', pen.url('check'))
    + tint('M62 440 C64 388 88 350 118 330 C104 366 102 404 106 440Z', '#2f4d8c', 0.3)
    + shape('M136 440 L144 366 C166 380 234 380 256 366 L264 440Z', pen.url('dress'))
    + shape('M144 372 L128 322 L146 315 L164 376Z', pen.url('dress'), 4) + shape('M256 372 L272 322 L254 315 L236 376Z', pen.url('dress'), 4)
    + dot(154, 378, 9, '#ffd76a', `stroke="${INK}" stroke-width="3.5"`) + dot(246, 378, 9, '#ffd76a', `stroke="${INK}" stroke-width="3.5"`)
    + shape('M178 398 L222 398 L218 440 L182 440Z', '#3f8f55', 3.5) + line('M184 404 L216 404', 2.5, '#d9f5c2', 'stroke-dasharray="5 5"')
    + shape('M154 312 C168 338 190 340 200 332 C210 340 232 338 246 312 C230 322 170 322 154 312Z', '#ffffff', 4);

  const earPose = { idle: [-28, 34], happy: [-16, 18], shocked: [-6, 6], thinking: [-34, 74] }[m] as [number, number];
  const ear = (s: number, deg: number): string => g(
    shape('M-26 6 C-44 -50 -40 -118 -10 -136 C24 -126 38 -58 26 6Z', pen.url('fur'))
    + shape('M-12 0 C-24 -46 -22 -94 -8 -110 C10 -98 18 -46 12 0Z', pen.url('inner'), 3)
    + (s > 0 ? shape('M-34 -34 C-20 -46 18 -46 32 -34 L32 -18 C16 -28 -18 -28 -34 -18Z', '#e5484d', 3.5) + shape('M30 -30 L52 -46 L50 -14Z', '#e5484d', 3.5) : ''),
    `transform="translate(${200 + s * 66} 104) rotate(${deg})"`);
  const ears = g(ear(-1, earPose[0]), 'class="ch-ear"') + g(ear(1, earPose[1]), 'class="ch-ear"');

  const braid = (s: number): string => g([0, 1, 2].map((i) => shape(`M-19 ${i * 30} C-26 ${i * 30 + 22} -10 ${i * 30 + 36} 0 ${i * 30 + 36} C10 ${i * 30 + 36} 26 ${i * 30 + 22} 19 ${i * 30}Z`, pen.url('hair'), 4)).join('')
    + shape('M-15 92 L15 92 L12 104 L-12 104Z', '#e5484d', 3.5) + shape('M-12 104 C-20 124 -8 134 0 138 C8 134 20 124 12 104Z', pen.url('hair'), 4),
  `transform="translate(${200 + s * 108} 224) rotate(${s * -8})"`);

  const face = braid(-1) + braid(1)
    + shape('M200 92 C274 92 314 140 314 196 C314 258 262 296 200 296 C138 296 86 258 86 196 C86 140 126 92 200 92Z', pen.url('fur'))
    + tint('M314 196 C314 258 262 296 200 296 C176 296 154 291 136 281 C220 288 284 238 288 132 C306 150 314 172 314 196Z', '#c48c74', 0.3)
    + shape('M92 172 C94 128 124 100 168 96 C160 124 136 142 118 150 C128 152 140 150 150 146 C132 166 110 172 92 172Z', pen.url('hair'), 4)
    + shape('M308 172 C306 128 276 100 200 96 C216 126 252 142 282 150 C272 154 262 154 252 152 C270 168 290 174 308 172Z', pen.url('hair'), 4)
    + shape('M190 226 C194 220 206 220 210 226 C210 234 204 238 200 240 C196 238 190 234 190 226Z', '#ef7f8a', 3);

  const hat = shape('M42 116 C84 86 148 78 200 78 C252 78 316 86 358 116 C320 134 260 128 200 128 C140 128 80 134 42 116Z', pen.url('straw'))
    + shape('M122 92 C124 44 160 22 200 22 C240 22 276 44 278 92 C248 104 152 104 122 92Z', pen.url('straw'))
    + line('M136 74 C170 86 230 86 264 74 M148 52 C176 62 224 62 252 52 M70 114 C120 102 280 102 330 114', 2.5, '#a8701f')
    + shape('M121 84 C160 100 240 100 279 84 L279 98 C240 114 160 114 121 98Z', '#3f8f55', 4)
    + g([0, 120, 240].map((a) => `<path d="M0 0 C-20 -8 -20 -30 -6 -30 C-2 -30 0 -27 0 -24 C0 -27 2 -30 6 -30 C20 -30 20 -8 0 0Z" fill="#8fdc6a" stroke="${INK}" stroke-width="3.5" transform="rotate(${a})"/>`).join('') + line('M0 0 C6 12 4 20 10 28', 4, '#3f7a35'), 'transform="translate(256 84) scale(.95)"');

  const o = { iris: '#c56a3d', irisDark: '#5d2618', rx: 23, ry: 28, lidColor: '#f3d8bd', lash: 6.5 };
  const lashes = line('M120 176 L110 168 M122 188 L110 184 M280 176 L290 168 M278 188 L290 184', 4);
  const eyes = {
    idle: eye(pen, 'l', 148, 194, o) + eye(pen, 'r', 252, 194, o) + lashes,
    happy: smileEye(148, 198, 24, 22, 7) + smileEye(252, 198, 24, 22, 7) + lashes,
    shocked: shockEye(148, 192, 28, 33, 6) + shockEye(252, 192, 28, 33, 6),
    thinking: eye(pen, 'l', 148, 194, { ...o, look: [-8, -7] }) + eye(pen, 'r', 252, 194, { ...o, look: [-8, -7] }) + lashes,
  }[m];
  const brow = {
    idle: line('M130 156 Q148 148 166 156 M234 156 Q252 148 270 156', 5, '#8a4d30'),
    happy: line('M130 158 Q148 146 166 156 M234 156 Q252 146 270 158', 5, '#8a4d30'),
    shocked: line('M126 150 Q146 138 164 150 M236 150 Q254 138 274 150', 5, '#8a4d30'),
    thinking: line('M130 152 Q148 144 168 154 M234 160 Q252 156 272 164', 5, '#8a4d30'),
  }[m];
  const mouth = {
    idle: line('M200 240 L200 246 M182 246 Q191 258 200 246 Q209 258 218 246', 4.5),
    happy: shape('M174 244 C188 252 212 252 226 244 C228 272 214 284 200 284 C186 284 172 272 174 244Z', '#94283a', 4.5) + shape('M192 249 L208 249 L207 260 L193 260Z', '#fff', 2.5) + oval(200, 275, 12, 7, '#ff8291'),
    shocked: shape('M184 252 C184 240 216 240 216 252 C220 278 212 286 200 286 C188 286 180 278 184 252Z', '#94283a', 4.5),
    thinking: line('M200 240 L200 246 M188 256 Q200 246 212 254', 4.5),
  }[m];

  const carrot = g(shape('M-20 -46 C-6 -56 12 -56 24 -44 C26 0 10 48 0 70 C-10 48 -24 0 -20 -46Z', pen.url('carrot'))
    + line('M-14 -22 L2 -20 M12 -4 L20 -6 M-12 6 L-2 8 M4 24 L10 22', 3.5, '#b1430f')
    + shape('M-2 -50 C-26 -66 -30 -88 -22 -98 C-10 -92 -4 -80 -2 -70 C-4 -90 4 -106 12 -108 C20 -96 14 -76 8 -66 C16 -80 28 -84 36 -80 C36 -64 18 -52 4 -48Z', '#69bf52', 4), '');
  const paw = (x: number, y: number, r = 0): string => g(shape('M-26 26 C-34 -4 -18 -26 2 -26 C24 -26 36 -4 28 24 C18 38 -18 38 -26 26Z', pen.url('fur'))
    + line('M-8 -18 L-7 -4 M10 -18 L9 -4', 3.5, '#b98a6c') + shape('M-32 26 L34 26 L38 60 L-36 60Z', pen.url('check'), 4), `transform="translate(${x} ${y}) rotate(${r})"`);
  const prop = {
    idle: g(g(carrot, 'transform="translate(318 336) rotate(28)"'), 'class="ch-prop"') + paw(310, 356, 0),
    happy: g(g(carrot, 'transform="translate(342 246) rotate(30) scale(1.08)"'), 'class="ch-prop"') + paw(334, 276, 10) + paw(70, 300, -14),
    shocked: paw(108, 300, -18) + paw(292, 300, 18) + g(carrot, 'transform="translate(346 400) rotate(112) scale(.9)"'),
    thinking: paw(146, 306, 20) + g(g(carrot, 'transform="translate(322 380) rotate(20)"'), 'class="ch-prop"') + paw(316, 396, 0),
  }[m];
  const extra = {
    idle: blush(118, 230, '#ff9a9a') + blush(282, 230, '#ff9a9a'),
    happy: blush(118, 230, '#ff8080', 22, 12) + blush(282, 230, '#ff8080', 22, 12) + sparkle(52, 64, 1.1) + sparkle(356, 122, 0.9, '#b9f29a'),
    shocked: sweat(338, 178, 1.1) + burst(56, 72, 1), thinking: thinkDots(70, 66) + blush(118, 230, '#ff9a9a') + blush(282, 230, '#ff9a9a'),
  }[m];
  const blushIn = m === 'shocked' ? '' : extra;
  return `<defs>${defs}</defs>${g(spin(ears, { idle: 3, happy: -5, shocked: 0, thinking: -5 }[m], 200, 290), 'class="ch-head"')}${g(body, 'class="ch-body"')}${g(spin(face + hat + eyes + brow + mouth + (blushIn || ''), { idle: 3, happy: -5, shocked: 0, thinking: -5 }[m], 200, 290), 'class="ch-head"')}${prop}${m === 'shocked' ? extra : ''}`;
}
