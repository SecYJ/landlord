import { blush, burst, dot, eye, g, INK, lin, line, rad, shape, shockEye, smileEye, sparkle, spin, sweat, thinkDots, tint, type Mood, type Pen } from './kit.ts';

/** 鶴九 — 沉穩牌師：丹頂鶴、藏青月紋長袍、銀絲半月鏡、灰羽扇。 */
export function crane(m: Mood, pen: Pen): string {
  const defs = lin(pen, 'robe', [[0, '#3c56a4'], [0.55, '#24356f'], [1, '#141d42']])
    + lin(pen, 'trim', [[0, '#eef4ff'], [1, '#a9b9dd']])
    + rad(pen, 'head', [[0, '#ffffff'], [0.7, '#eef2fb'], [1, '#c3cde4']])
    + lin(pen, 'crown', [[0, '#ff6b5e'], [1, '#b81f33']])
    + lin(pen, 'beak', [[0, '#f0cf78'], [0.6, '#c39a45'], [1, '#7e6228']], [1, 0, 0, 1])
    + lin(pen, 'neck', [[0, '#3a4058'], [1, '#1f2336']])
    + lin(pen, 'plume', [[0, '#f7f9ff'], [0.55, '#b9c5e0'], [1, '#5a6890']]);

  const back = shape('M58 330 C18 300 10 236 34 196 C40 232 58 250 84 262 C70 230 74 206 88 186 C98 232 120 262 150 292Z', '#2a3152')
    + shape('M342 330 C382 300 390 236 366 196 C360 232 342 250 316 262 C330 230 326 206 312 186 C302 232 280 262 250 292Z', '#2a3152')
    + tint('M50 310 C30 280 26 246 36 218 C44 252 62 270 92 284Z', '#5b6694', 0.6)
    + tint('M350 310 C370 280 374 246 364 218 C356 252 338 270 308 284Z', '#5b6694', 0.6);

  const robe = shape('M24 440 C30 352 92 312 158 294 L242 294 C308 312 370 352 376 440Z', pen.url('robe'))
    + tint('M24 440 C30 372 70 334 116 314 C82 350 70 396 72 440Z', '#0d1433', 0.45)
    + tint('M376 440 C370 372 330 334 284 314 C318 350 330 396 328 440Z', '#0d1433', 0.3)
    // 月與雲水紋
    + g(dot(98, 392, 23, '#dfe9ff') + dot(107, 385, 20, '#2b3e80')
      + line('M250 418 q13 -15 26 0 q13 -15 26 0 q13 -15 26 0', 3.5, '#c9d8ff')
      + line('M262 402 q13 -15 26 0 q13 -15 26 0', 3, '#c9d8ff'), 'opacity=".55"')
    + shape('M158 294 L200 372 L242 294 L226 288 L200 336 L174 288Z', '#fbfcff', 4)
    + shape('M152 296 L200 392 L190 440 L166 440 C166 390 150 340 134 304Z', pen.url('trim'), 4)
    + shape('M248 296 L200 392 L210 440 L234 440 C234 390 250 340 266 304Z', pen.url('trim'), 4)
    + line('M148 312 C164 350 176 392 178 436 M252 312 C236 350 224 392 222 436', 2.5, '#6f82b8');

  const neck = shape('M164 308 C172 262 158 226 164 186 L236 186 C242 226 228 262 236 308 C216 322 184 322 164 308Z', pen.url('neck'))
    + tint('M168 304 C174 262 162 226 166 190 L180 190 C176 230 188 268 182 310Z', '#fff', 0.88)
    + tint('M232 304 C226 262 238 226 234 190 L224 190 C228 230 214 268 220 310Z', '#fff', 0.5);

  const ruffle = m === 'shocked'
    ? shape('M150 96 L138 52 L166 78 L172 34 L194 70 L212 28 L224 72 L254 46 L248 92Z', '#eef2fb')
    : shape('M232 84 C256 58 288 56 306 68 C286 70 276 78 270 90 C288 88 300 96 306 108 C286 102 268 106 250 116Z', pen.url('plume'));

  const head = ruffle
    + shape('M136 142 C132 92 162 66 202 66 C244 66 270 96 264 144 C260 184 234 206 198 206 C162 206 140 182 136 142Z', pen.url('head'))
    + tint('M264 140 C260 184 234 206 198 206 C180 206 166 200 156 190 C204 200 242 180 250 100 C260 112 266 126 264 140Z', '#8f9dc2', 0.35)
    + shape('M160 90 C166 68 186 60 206 61 C228 62 244 74 247 88 C232 78 222 90 208 80 C196 90 180 76 160 90Z', pen.url('crown'), 4)
    + tint('M174 80 C184 70 200 67 216 69 C204 73 192 75 182 81Z', '#ffc1ae', 0.7);

  const beak = m === 'shocked'
    ? shape('M170 160 C156 172 132 180 104 178 C128 196 164 198 204 178Z', pen.url('beak'))
      + shape('M178 186 C166 206 152 222 138 230 C168 232 196 214 208 184Z', '#a47f35')
      + tint('M176 188 C170 198 164 206 158 212 C178 208 192 198 200 186Z', '#7c2230')
    : shape('M172 152 C164 176 142 206 112 228 C148 226 194 206 216 170 C206 154 188 148 172 152Z', pen.url('beak'))
      + line(m === 'happy' ? 'M124 220 C156 212 186 200 212 166 q8 -2 12 4' : 'M122 220 C154 206 182 192 210 172', 3)
      + tint('M176 158 C170 176 158 192 142 208 C164 194 182 178 190 158Z', '#fff2c0', 0.6);

  const eyeOpts = { iris: '#6d8fe0', irisDark: '#21356f', rx: 16, ry: 17, lidColor: '#dfe5f3', lash: 6 };
  const eyes = {
    idle: eye(pen, 'l', 158, 134, { ...eyeOpts, lid: 0.3, look: [0, 3] }) + eye(pen, 'r', 228, 132, { ...eyeOpts, lid: 0.3, look: [-2, 3] }),
    happy: smileEye(158, 136, 17, 14) + smileEye(228, 134, 17, 14),
    shocked: shockEye(156, 132, 20, 24, 5) + shockEye(230, 130, 20, 24, 5),
    thinking: eye(pen, 'l', 158, 134, { ...eyeOpts, lid: 0.42, look: [7, 2] }) + eye(pen, 'r', 228, 132, { ...eyeOpts, lid: 0.42, look: [7, 2] }),
  }[m];
  const brow = {
    idle: line('M138 110 Q156 102 174 110 M212 108 Q230 100 248 110', 5, '#56628c'),
    happy: line('M138 106 Q156 94 174 104 M212 102 Q230 92 248 104', 5, '#56628c'),
    shocked: '',
    thinking: line('M138 112 Q156 110 176 116 M210 104 Q230 92 250 102', 5, '#56628c'),
  }[m];
  const lens = 'M-25 0 H25 A25 25 0 0 1 -25 0Z';
  const spec = (x: number, y: number): string =>
    `<path d="${lens}" transform="translate(${x} ${y})" fill="#cfe6ff" fill-opacity=".28" stroke="#dfe6f5" stroke-width="4.5"/><path d="${lens}" transform="translate(${x} ${y})" fill="none" stroke="#65749e" stroke-width="1.6"/>`;
  const glasses = spin(spec(158, 144) + spec(228, 142) + line('M183 145 Q193 138 203 144', 4, '#cdd7ec')
    + line('M253 142 C272 150 276 190 262 226 C256 252 262 270 258 292', 2.5, '#dfe6f5', 'stroke-dasharray="2 6"'), m === 'shocked' ? 11 : 0, 194, 150);

  const feather = (a: number, len: number): string => g(
    shape(`M0 0 C-19 ${-len * 0.45} -17 ${-len * 0.88} 0 ${-len} C17 ${-len * 0.88} 19 ${-len * 0.45} 0 0Z`, pen.url('plume'), 3.5)
    + line(`M0 -8 L0 ${-len + 12}`, 2, '#7685ad')
    + dot(0, -len + 22, 6, '#24356f') + dot(0, -len + 22, 2.4, '#e4484d'), `transform="rotate(${a})"`);
  const fan = [-66, -44, -22, 0, 22, 44, 66].map((a) => feather(a, 104)).join('')
    + shape('M-8 -6 L8 -6 L6 46 L-6 46Z', '#7a4a2b', 3.5) + dot(0, -2, 11, '#e9c766', `stroke="${INK}" stroke-width="3.5"`)
    + line('M0 46 C4 58 -6 66 0 80', 3, '#e4484d');
  const wing = (flip = 1): string => g(shape('M-14 30 C-30 10 -24 -14 -2 -16 C20 -18 34 0 30 22 C40 18 46 28 38 38 C22 56 0 52 -14 30Z', '#f6f8ff')
    + line('M6 -2 C16 2 20 12 18 22 M-8 4 C2 8 6 18 4 28', 3, '#7685ad')
    + tint('M30 22 C40 18 46 28 38 38 C30 46 22 48 14 48 C26 42 30 34 30 22Z', '#2d3450'), `transform="scale(${flip} 1)"`);
  const place = { idle: [306, 352, 12], happy: [318, 300, 22], shocked: [326, 398, 64], thinking: [214, 296, -8] }[m] as [number, number, number];
  const prop = g(g(fan, `class="ch-prop" transform="rotate(${place[2]})"`) + g(wing(), 'transform="translate(-6 18)"'), `transform="translate(${place[0]} ${place[1]})"`);

  const extra = {
    idle: '',
    happy: sparkle(72, 96, 1.1) + sparkle(330, 60, 0.8) + blush(140, 164, '#ff9aa2', 13, 7) + blush(248, 162, '#ff9aa2', 13, 7),
    shocked: sweat(292, 118, 1.1) + burst(80, 78, 1),
    thinking: thinkDots(292, 92),
  }[m];
  const headGroup = g(neck + g(head + eyes + brow + beak + glasses, `transform="rotate(${{ idle: -2, happy: -6, shocked: 3, thinking: 5 }[m]} 200 200)"`), 'class="ch-head"');
  return `<defs>${defs}</defs>${back}${g(robe, 'class="ch-body"')}${headGroup}${prop}${extra}`;
}
