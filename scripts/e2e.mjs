/**
 * 端對端驗證（使用系統已安裝的 Chrome 或 Edge）。
 *   npm run build && npm run e2e
 * 截圖輸出到 .e2e/
 */
import { copyFileSync, existsSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { chromium } from 'playwright-core';
import { startServer } from './serve.mjs';

const root = resolve(import.meta.dirname, '..');
const out = join(root, '.e2e');
rmSync(out, { recursive: true, force: true });
mkdirSync(out, { recursive: true });
const KEY = 'lantern-landlord/profile';
const PORT = 4390;
const BASE = `http://127.0.0.1:${PORT}/?e2e`;

let failures = 0;
const check = (ok, text) => {
  console.log(`  ${ok ? '✔' : '✘'} ${text}`);
  if (!ok) failures++;
};
const section = (t) => console.log(`\n■ ${t}`);

async function launch() {
  for (const channel of ['chrome', 'msedge']) {
    try {
      return await chromium.launch({ channel });
    } catch { /* 換下一個 */ }
  }
  throw new Error('找不到 Chrome 或 Edge');
}

/** 開一個全新存檔的頁面，並記錄所有錯誤與請求 */
async function open(browser, { viewport = { width: 1280, height: 720 }, profile, url = BASE } = {}) {
  const ctx = await browser.newContext({ viewport });
  const page = await ctx.newPage();
  const log = { errors: [], requests: [], bad: [] };
  page.on('console', (m) => ['error', 'warning'].includes(m.type()) && log.errors.push(`${m.type()}: ${m.text()}`));
  page.on('pageerror', (e) => log.errors.push(`pageerror: ${e.message}`));
  page.on('request', (r) => log.requests.push(r.url()));
  page.on('requestfailed', (r) => log.bad.push(`failed ${r.url()}`));
  page.on('response', (r) => r.status() >= 400 && log.bad.push(`${r.status()} ${r.url()}`));
  await page.addInitScript(([k, p]) => {
    if (!localStorage.getItem(k)) localStorage.setItem(k, JSON.stringify(p));
  }, [KEY, { settings: { pace: 0.12, timer: true }, ...profile }]);
  await page.goto(url);
  await page.waitForSelector('[data-testid=lobby]');
  return { ctx, page, log };
}
const T = (id) => `[data-testid="${id}"]`;
const saved = (page) => page.evaluate((k) => JSON.parse(localStorage.getItem(k)), KEY);
const buttons = (page) => page.$$eval('[data-testid=actions] button:not([disabled])', (e) => e.map((x) => x.dataset.testid));
const num = (s) => Number(s.replace(/[^\d−-]/g, '').replace('−', '-'));

/** 依畫面上的按鈕打完一局 */
async function playRound(page, seen, onTurn) {
  const deadline = Date.now() + 240_000;
  while (Date.now() < deadline) {
    if (await page.$(T('result'))) return true;
    const ids = await buttons(page);
    const press = async (id) => {
      seen.add(id);
      await page.click(T(id), { timeout: 1500 }).catch(() => {});
    };
    if (ids.includes('call')) await press('call');
    else if (ids.includes('rob')) await press('rob');
    else if (ids.includes('dbl2')) await press('dbl2');
    else if (ids.includes('hint')) {
      if (onTurn) await onTurn(page);
      await press('hint');
      await press('play');
    } else if (ids.includes('pass')) await press('pass');
    await page.waitForTimeout(40);
  }
  return false;
}

/** 重要元件必須在視窗內，且兩兩不重疊 */
async function layout(page, selectors, allow = []) {
  return page.evaluate(([sels, ok]) => {
    const issues = [];
    const boxes = sels.flatMap((s) => [...document.querySelectorAll(s)].filter((e) => e.offsetParent !== null || getComputedStyle(e).position === 'fixed').map((e, i) => {
      const r = e.getBoundingClientRect();
      return { s: `${s}#${i}`, sel: s, l: r.left, t: r.top, r: r.right, b: r.bottom };
    })).filter((x) => x.r - x.l > 1 && x.b - x.t > 1);
    for (const x of boxes) if (x.l < -1 || x.t < -1 || x.r > innerWidth + 1 || x.b > innerHeight + 1) issues.push(`超出視窗 ${x.s}`);
    for (let i = 0; i < boxes.length; i++) for (let j = i + 1; j < boxes.length; j++) {
      const [p, q] = [boxes[i], boxes[j]];
      if (ok.some(([a, b]) => (p.sel === a && q.sel === b) || (p.sel === b && q.sel === a))) continue;
      const w = Math.min(p.r, q.r) - Math.max(p.l, q.l);
      const h = Math.min(p.b, q.b) - Math.max(p.t, q.t);
      if (w > 3 && h > 3) issues.push(`重疊 ${p.s} × ${q.s}（${w.toFixed(0)}×${h.toFixed(0)}）`);
    }
    if (document.documentElement.scrollWidth > innerWidth + 1) issues.push('出現水平捲動');
    return issues;
  }, [selectors, allow]);
}

const server = await startServer(PORT);
const browser = await launch();
try {
  // ───────── 1. 完整流程 ─────────
  section('完整流程：選角 → 進場 → 叫/搶 → 加倍 → 出牌 → 結算 → 再來一局');
  {
    const { ctx, page, log } = await open(browser);
    await page.click(T('char-tanuki'));
    check((await saved(page)).character === 'tanuki', '選角寫入存檔');
    await page.click(T('char-crane'), { force: true });
    check((await saved(page)).character === 'tanuki', '未解鎖角色不能選');
    await page.screenshot({ path: join(out, '01-lobby.png') });
    const before = (await saved(page)).beans;
    await page.click(T('room-novice'));
    await page.waitForSelector(T('table'));
    const seen = new Set();
    let dragged = null;
    const ok = await playRound(page, seen, async (p) => {
      if (dragged) return;
      // 拖曳滑過整手牌：應自動挑出合法牌型
      const cards = await p.$$eval('.hand .card', (e) => e.map((x) => x.getBoundingClientRect()).map((r) => [r.left, r.top, r.height]));
      const [a, b] = [cards[0], cards[cards.length - 1]];
      await p.mouse.move(b[0] + 12, b[1] + b[2] / 2);
      await p.mouse.down();
      await p.mouse.move(a[0] + 12, a[1] + a[2] / 2, { steps: 14 });
      await p.mouse.up();
      const up = await p.$$eval('.hand .card.up', (e) => e.length);
      dragged = { up };
      await p.keyboard.press('Escape');
      dragged.cleared = await p.$$eval('.hand .card.up', (e) => e.length);
      await p.screenshot({ path: join(out, '03-turn.png') });
    });
    check(ok, '打到分出勝負');
    check(seen.has('dbl2') && seen.has('hint'), `按鈕流程走過 ${[...seen].join('、')}`);
    check(dragged && dragged.up > 0 && dragged.cleared === 0, `拖曳滑選有效（選起 ${dragged?.up} 張），Esc 可清除`);
    await page.waitForTimeout(700);
    await page.screenshot({ path: join(out, '04-result.png') });
    const after = await saved(page);
    const deltas = await page.$$eval('[data-testid^=delta-]', (e) => e.map((x) => x.textContent));
    check(after.beans === before + num(deltas[0]) && after.beans !== before, `福豆更新 ${before} → ${after.beans}（${deltas[0]}）`);
    check(deltas.map(num).reduce((x, y) => x + y) === 0, '三家輸贏總和為零');
    check(after.games === 1 && after.wins + (num(deltas[0]) < 0 ? 1 : 0) === 1, '戰績寫入');
    await page.click(T('again'));
    await page.waitForFunction(() => !document.querySelector('[data-testid=result]') && document.querySelectorAll('.hand .card').length === 17, null, { timeout: 15_000 });
    check(true, '再來一局重新發牌');
    check(await playRound(page, seen), '第二局也能打完');
    await page.click(T('to-lobby'));
    await page.waitForSelector(T('lobby'));
    check((await saved(page)).games === 2, '回大廳，累計兩局');
    await page.reload();
    await page.waitForSelector(T('lobby'));
    check((await page.textContent(T('beans'))).replace(/,/g, '') === String((await saved(page)).beans), '重新整理後存檔仍在');
    check(log.errors.length === 0, `主控台零錯誤零警告${log.errors.length ? `：${log.errors.join(' | ')}` : ''}`);
    check(log.bad.length === 0, `零失敗請求${log.bad.length ? `：${log.bad.join(' | ')}` : ''}`);
    check(log.requests.every((u) => u.startsWith(`http://127.0.0.1:${PORT}/`) || /^(data|blob):/.test(u)), `全部 ${log.requests.length} 個請求皆為本機`);
    await ctx.close();
  }

  // ───────── 2. 托管、記牌器、四個場次 ─────────
  section('托管與記牌器：四個場次各打一局');
  for (const [room, beans] of [['novice', 8000], ['adept', 9000], ['master', 90000], ['summit', 900000]]) {
    const { ctx, page, log } = await open(browser, { profile: { beans } });
    await page.click(T(`room-${room}`));
    await page.click(T('auto'));
    if (room === 'novice') {
      await page.keyboard.press('c');
      check(!(await page.isVisible(T('counter'))), '記牌器可關閉');
      await page.keyboard.press('c');
      check(await page.isVisible(T('counter')), '記牌器可開啟');
    }
    const t0 = Date.now();
    await page.waitForSelector(T('result'), { timeout: 200_000 });
    const s = await saved(page);
    check(s.games === 1 && log.errors.length === 0 && log.bad.length === 0, `${room}：托管打完一局（${((Date.now() - t0) / 1000).toFixed(0)} 秒），零錯誤 ${log.errors.join(' | ')}`);
    await ctx.close();
  }

  // ───────── 3. 版面 ─────────
  section('各種視窗比例：不破版、不重疊');
  const views = [[1920, 1080], [1366, 768], [1280, 720], [1024, 768], [2560, 1080], [800, 600], [430, 900]];
  for (const [width, height] of views) {
    const { ctx, page, log } = await open(browser, { viewport: { width, height } });
    const portrait = height > width;
    const lobby = await layout(page, ['.lobby h1', '.purse-box', '.lobby nav', '.who-text', '.cast', ...(portrait ? [] : ['.hero-window', '.stats']), '.room']);
    if (portrait) for (let i = lobby.length - 1; i >= 0; i--) if (lobby[i].startsWith('超出視窗')) lobby.splice(i, 1); // 直式大廳可捲動
    await page.screenshot({ path: join(out, `10-lobby-${width}x${height}.png`) });
    await page.click(T('room-novice'));
    for (let i = 0; i < 1500 && !(await buttons(page)).some((b) => b === 'dbl1' || b === 'play' || b === 'hint'); i++) {
      const ids = await buttons(page);
      for (const b of ['call', 'rob']) if (ids.includes(b)) await page.click(T(b)).catch(() => {});
      await page.waitForTimeout(30);
    }
    // 塞進最擁擠的情境：地主 20 張、兩家各出十張、氣泡全開
    await page.evaluate(async () => {
      const t = window.__table;
      t.fx.el.querySelectorAll('.fx-banner').forEach((e) => e.remove());
      t.hand.set([53, 52, 51, 50, 47, 46, 43, 42, 39, 38, 35, 34, 31, 30, 27, 23, 19, 15, 11, 7]);
      const src = document.querySelector('.hand .card');
      for (const s of [0, 1, 2]) {
        const v = t.seats[s];
        v.zone.style.setProperty('--n', '10');
        v.zone.replaceChildren(...Array.from({ length: 10 }, (_, i) => {
          const c = src.cloneNode(true);
          c.className = 'card played';
          c.style.cssText = `--i:${i}`;
          return c;
        }));
        v.bubble.textContent = '半條燈市都是我的鋪子，價高者得！';
        v.bubble.classList.add('on');
        v.dbl.textContent = '×4';
        v.clock.classList.add('on');
        v.clock.textContent = '25';
      }
      await new Promise((r) => setTimeout(r, 400));
    });
    const table = await layout(page, ['.bar-left', '.bar-mid', '.bar-right', '.counter', '.seat .frame', '.seat .plate', '.stack', '.zone', '.actions', '.hand', '.clock', '.bubble'],
      [['.seat .frame', '.seat .plate']]);
    await page.screenshot({ path: join(out, `11-table-${width}x${height}.png`) });
    check(!lobby.length && !table.length && !log.errors.length, `${width}×${height}${[...lobby, ...table, ...log.errors].length ? `：${[...lobby, ...table, ...log.errors].join('；')}` : ''}`);
    await ctx.close();
  }

  // ───────── 智能選牌 ─────────
  section('拖曳智能選牌');
  {
    const { ctx, page } = await open(browser);
    await page.click(T('room-novice'));
    await page.waitForTimeout(900);
    // 手牌 A 9 8 7 7 6 5 K → 滑過 9~5，應挑出 98765 並放過多的 7
    for (const [cards, prev, want, name] of [
      [[47, 27, 23, 19, 18, 15, 11], null, [27, 23, 19, 15, 11], '首出：自動組成順子'],
      [[27, 26, 23, 22, 19, 18, 3], null, [27, 26, 23, 22, 19, 18], '首出：自動組成連對'],
      [[47, 27, 26, 19, 18, 3], { type: 'pair', rank: 2, len: 1, size: 2 }, [19, 18], '跟對子：挑最小可壓的一對'],
    ]) {
      await page.evaluate(([c, p]) => {
        const { hand } = window.__table;
        hand.select([]);
        hand.set(c);
        hand.prev = p;
      }, [cards, prev]);
      await page.waitForTimeout(220);
      const box = await page.$$eval('.hand .card', (e) => e.map((x) => x.getBoundingClientRect()).map((r) => [r.left + 14, r.top + r.height / 2]));
      await page.mouse.move(...box[0]);
      await page.mouse.down();
      await page.mouse.move(...box[box.length - 1], { steps: 12 });
      const pick = (cls) => page.$$eval(`.hand .card.${cls}`, (e) => e.map((x) => Number(x.dataset.card)).sort((a, b) => b - a).map((c) => c >> 2).join());
      const target = want.map((c) => c >> 2).join();
      const glow = await pick('smart');
      await page.waitForTimeout(150);
      await page.screenshot({ path: join(out, '02-drag.png') });
      await page.mouse.up();
      check(glow === target && (await pick('up')) === target, name);
    }
    await ctx.close();
  }

  // ───────── 4. 特效 ─────────
  section('特效與音效');
  {
    const { ctx, page, log } = await open(browser);
    await page.click(T('room-novice'));
    await page.waitForTimeout(400);
    const shots = { bomb: [330, 900], rocket: [620, 1500], plane: [760, 900], sweep: [320, 600], spring: [900, 400], confetti: [420, 200] };
    for (const [name, [at, rest]] of Object.entries(shots)) {
      const alive = await page.evaluate(async ([n, ms]) => {
        const { fx } = window.__table;
        if (n === 'bomb') { fx.bomb(new DOMRect(40, 60, 100, 100), innerWidth / 2, innerHeight * 0.42); fx.banner('炸彈', 'bomb'); }
        if (n === 'rocket') fx.rocket();
        if (n === 'plane') { fx.plane(); fx.banner('飛機', 'plane', 0.56); }
        if (n === 'sweep') { fx.sweep(new DOMRect(440, 320, 400, 110), true); fx.banner('順子', 'straight'); }
        if (n === 'spring') { fx.spring(); fx.banner('春天', 'spring'); }
        if (n === 'confetti') fx.confetti();
        await new Promise((r) => setTimeout(r, ms));
        return fx.ps.length + document.querySelectorAll('.fx > :not(canvas)').length;
      }, [name, at]);
      await page.screenshot({ path: join(out, `20-fx-${name}.png`) });
      check(alive > 0, `${name} 特效有畫面（${alive} 個元素）`);
      await page.waitForTimeout(rest);
    }
    await page.waitForTimeout(3500);
    check(await page.evaluate(() => window.__table.fx.ps.length < 40 && !document.querySelector('.fx-plane, .fx-rocket, .fx-bomb, .fx-ring, .fx-flash')), '特效播完會清乾淨');
    check(log.errors.length === 0, `零錯誤 ${log.errors.join(' | ')}`);
    await ctx.close();
  }

  // ───────── 5. 破產救濟與離桌 ─────────
  section('破產救濟與中途離桌');
  {
    const { ctx, page } = await open(browser, { profile: { beans: 50 } });
    await page.click(T('room-novice'), { force: true });
    check(await page.isVisible(T('lobby')) && !(await page.$(T('table'))), '福豆不足不能入場');
    await page.click(T('relief'));
    check((await saved(page)).beans === 3050 && !(await page.$(T('relief'))), '領取救濟 50 → 3050，領完按鈕消失');
    await page.click(T('room-novice'));
    await page.waitForSelector(T('table'));
    await page.click(T('leave'));
    await page.click(T('confirm-leave'));
    await page.waitForSelector(T('lobby'));
    const s = await saved(page);
    check(s.games === 1 && s.wins === 0 && s.beans < 3050, `中途離桌以落敗計（剩 ${s.beans}）`);
    await ctx.close();
  }

  // ───────── 6. 自訂立繪 ─────────
  section('立繪替換接口');
  {
    const dir = join(root, 'dist/assets/characters/rabbit');
    mkdirSync(dir, { recursive: true });
    const files = ['idle.png', 'happy.webp'].map((f) => join(dir, f));
    const mine = files.filter((f) => !existsSync(f));
    if (mine.length !== files.length) console.log('  （dist 已有自訂兔小禾立繪，略過此段）');
    else try {
      const { ctx: c0, page: p0 } = await open(browser);
      const png = await p0.evaluate(() => {
        const c = document.createElement('canvas');
        c.width = 412; c.height = 474;
        c.getContext('2d').fillRect(60, 60, 292, 414);
        return [c.toDataURL('image/png'), c.toDataURL('image/webp')].map((u) => u.split(',')[1]);
      });
      await c0.close();
      png.forEach((b, i) => writeFileSync(files[i], Buffer.from(b, 'base64')));
      const { ctx, page, log } = await open(browser);
      const src = () => page.$eval('.portrait.hero', (e) => e.querySelector('img')?.getAttribute('src') ?? 'svg');
      check((await src()).endsWith('rabbit/idle.png'), 'idle.png 自動優先載入');
      await page.click(T('char-rabbit'));
      check((await src()).endsWith('rabbit/happy.webp'), 'happy.webp 自動優先載入');
      await page.click(T('char-tanuki'));
      check((await src()) === 'svg', '沒有自訂圖的角色維持內建立繪');
      check(log.bad.length === 0 && log.errors.length === 0, '缺圖不會產生 404');
      await ctx.close();
    } finally {
      for (const f of files) rmSync(f, { force: true });
    }
  }

  // ───────── 7. 完全離線：file:// 雙擊開啟 + 斷網 ─────────
  section('完全斷網，直接以檔案開啟 dist/index.html');
  {
    // 複製到獨立位置，證明單一檔案就能跑
    const solo = join(out, 'solo.html');
    copyFileSync(join(root, 'dist/index.html'), solo);
    const { ctx, page, log } = await open(browser, { url: `${pathToFileURL(solo).href}?e2e` });
    await ctx.setOffline(true);
    await page.click(T('room-novice'));
    await page.click(T('auto'));
    await page.waitForSelector(T('result'), { timeout: 200_000 });
    check(true, '斷網狀態打完一局');
    check(page.workers().length === 1, 'AI 仍在背景執行緒運算');
    check(log.requests.every((u) => /^(file|data|blob):/.test(u)), `沒有任何網路請求（共 ${log.requests.length} 個本機資源）`);
    check(log.errors.length === 0 && log.bad.length === 0, `零錯誤 ${[...log.errors, ...log.bad].join(' | ')}`);
    await ctx.close();
  }
} finally {
  await browser.close();
  server.close();
}
console.log(`\n${failures ? `✘ ${failures} 項未通過` : '✔ E2E 全部通過'}（截圖在 .e2e/）`);
process.exit(failures ? 1 : 0);
