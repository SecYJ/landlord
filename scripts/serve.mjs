/** 零依賴本機伺服器：npm start [-- --port 4173]。立繪清單每次請求即時掃描，放圖後重新整理就生效。 */
import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { extname, join, normalize, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { scanCharacters } from './character-manifest.mjs';

const ROOT = resolve(import.meta.dirname, '../dist');
const TYPES = {
  '.html': 'text/html; charset=utf-8', '.json': 'application/json', '.png': 'image/png', '.webp': 'image/webp',
  '.svg': 'image/svg+xml', '.js': 'text/javascript', '.css': 'text/css',
};

export function startServer(port = 4173) {
  const server = createServer(async (req, res) => {
    try {
      const path = decodeURIComponent(new URL(req.url, 'http://x').pathname);
      if (path === '/assets/characters/manifest.json') {
        res.writeHead(200, { 'Content-Type': TYPES['.json'], 'Cache-Control': 'no-store' });
        res.end(JSON.stringify(scanCharacters(join(ROOT, 'assets/characters'))));
        return;
      }
      const file = normalize(join(ROOT, path === '/' ? 'index.html' : path));
      if (!file.startsWith(ROOT + sep) || !(await stat(file)).isFile()) throw new Error('not found');
      res.writeHead(200, { 'Content-Type': TYPES[extname(file)] ?? 'application/octet-stream', 'Cache-Control': 'no-cache' });
      res.end(await readFile(file));
    } catch {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('找不到檔案');
    }
  });
  return new Promise((ok, fail) => {
    server.once('error', fail);
    server.listen(port, '127.0.0.1', () => ok(server));
  });
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const i = process.argv.indexOf('--port');
  const port = i > 0 ? Number(process.argv[i + 1]) : 4173;
  try {
    await stat(join(ROOT, 'index.html'));
  } catch {
    console.error('還沒打包，請先執行 npm run build');
    process.exit(1);
  }
  try {
    await startServer(port);
    console.log(`燈市鬥地主已啟動：http://127.0.0.1:${port}（Ctrl+C 結束）`);
  } catch (e) {
    console.error(e.code === 'EADDRINUSE' ? `連接埠 ${port} 已被使用，請改用 npm start -- --port 4180` : e);
    process.exit(1);
  }
}
