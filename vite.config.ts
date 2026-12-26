import { resolve } from 'node:path';
import { defineConfig, type Plugin } from 'vite';
import { scanCharacters } from './scripts/character-manifest.mjs';

const CHAR_DIR = resolve(import.meta.dirname, 'public/assets/characters');
const VIRTUAL = 'virtual:character-manifest';
const MANIFEST_PATH = '/assets/characters/manifest.json';

/** 自訂立繪清單：開發時即時掃描，打包時寫成 JSON 並內嵌一份供 file:// 使用。 */
function characterManifest(): Plugin {
  return {
    name: 'character-manifest',
    resolveId: (id) => (id === VIRTUAL ? `\0${VIRTUAL}` : undefined),
    load: (id) => (id === `\0${VIRTUAL}` ? `export default ${JSON.stringify(scanCharacters(CHAR_DIR))}` : undefined),
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        if (req.url?.split('?')[0] !== MANIFEST_PATH) return next();
        res.setHeader('Content-Type', 'application/json');
        res.end(JSON.stringify(scanCharacters(CHAR_DIR)));
      });
    },
    generateBundle() {
      this.emitFile({ type: 'asset', fileName: MANIFEST_PATH.slice(1), source: JSON.stringify(scanCharacters(CHAR_DIR)) });
    },
  };
}

/** 把 JS 與 CSS 內嵌進 index.html，讓 dist/index.html 可以直接雙擊開啟。 */
function singleFile(): Plugin {
  return {
    name: 'single-file',
    apply: 'build',
    enforce: 'post',
    generateBundle(_, bundle) {
      const html = bundle['index.html'];
      if (html?.type !== 'asset') throw new Error('找不到 index.html');
      let text = String(html.source);
      for (const [name, item] of Object.entries(bundle)) {
        const file = name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        if (item.type === 'chunk') {
          const code = item.code.replace(/<\/script/gi, '<\\/script').replace(/<!--/g, '<\\!--');
          text = text.replace(new RegExp(`<script[^>]*src="[^"]*${file}"[^>]*></script>`), '')
            .replace('</body>', () => `<script type="module">${code}</script>\n  </body>`);
          delete bundle[name];
        } else if (name.endsWith('.css')) {
          const css = String(item.source).replace(/<\/style/gi, '<\\/style');
          text = text.replace(new RegExp(`<link[^>]*href="[^"]*${file}"[^>]*>`), () => `<style>${css}</style>`);
          delete bundle[name];
        }
      }
      html.source = text;
    },
  };
}

export default defineConfig({
  base: './',
  plugins: [characterManifest(), singleFile()],
  // file:// 底下 Chrome 不允許 blob 的模組型 Worker，傳統型才行
  worker: { format: 'iife' },
  build: { target: 'es2022', cssCodeSplit: false, modulePreload: false, chunkSizeWarningLimit: 900 },
  server: { host: '127.0.0.1' },
});
