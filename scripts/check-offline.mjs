/** 靜態離線檢查：打包結果不得引用任何外部資源，原始碼不得呼叫遠端 API，執行期依賴必須為零。 */
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';

const root = resolve(import.meta.dirname, '..');
const problems = [];
const walk = (d) => readdirSync(d).flatMap((f) => {
  const p = join(d, f);
  return statSync(p).isDirectory() ? walk(p) : [p];
});

// XML 命名空間只是識別字串，不會發出請求
const NAMESPACES = /https?:\/\/www\.w3\.org\/(2000\/svg|1999\/xlink|1998\/Math\/MathML|1999\/xhtml)/g;
const EXTERNAL = /(?:https?:|wss?:)?\/\/[a-z0-9-]+(?:\.[a-z0-9-]+)+[^\s"'`)<]*/gi;
const API = /\b(XMLHttpRequest|WebSocket|EventSource|sendBeacon|importScripts)\b/g;

const files = [...walk(join(root, 'dist')), ...walk(join(root, 'src')), join(root, 'index.html')]
  .filter((f) => /\.(html|js|ts|css|json)$/.test(f));
if (!files.some((f) => f.includes('dist'))) problems.push('dist 不存在，請先 npm run build');
for (const f of files) {
  const text = readFileSync(f, 'utf8').replace(NAMESPACES, '');
  const code = f.endsWith('.ts') ? text.replace(/^\s*(\/\/|\*|\/\*).*$/gm, '') : text;
  for (const m of code.match(EXTERNAL) ?? []) if (/^(https?|wss?):/i.test(m) || /(src|href)=["']?\/\//.test(code)) problems.push(`${f}: 外部網址 ${m}`);
  for (const m of code.match(API) ?? []) problems.push(`${f}: 網路 API ${m}`);
  for (const m of code.matchAll(/\bfetch\(\s*([^),]+)/g)) if (!/^["'`]\.\//.test(m[1])) problems.push(`${f}: fetch 目標不是相對路徑 ${m[1]}`);
}
const pkg = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'));
if (Object.keys(pkg.dependencies ?? {}).length) problems.push('package.json 有執行期依賴');

if (problems.length) {
  console.error('✘ 離線檢查未通過\n' + problems.map((p) => `  ${p}`).join('\n'));
  process.exit(1);
}
console.log(`✔ 離線檢查通過：掃描 ${files.length} 個檔案，零外部資源、零遠端 API、零執行期依賴`);
