/** 掃描 assets/characters，列出實際存在的自訂立繪。開發伺服器、打包、正式伺服器共用。 */
import { readdirSync, existsSync } from 'node:fs';
import { join } from 'node:path';

export const CHARACTER_IDS = ['rabbit', 'redpanda', 'tanuki', 'toad', 'crane'];
const MOODS = ['idle', 'happy', 'shocked', 'thinking'];
const EXTS = ['png', 'webp']; // 同名時 png 優先

export function scanCharacters(dir) {
  const out = {};
  for (const id of CHARACTER_IDS) {
    const folder = join(dir, id);
    if (!existsSync(folder)) continue;
    const files = new Set(readdirSync(folder));
    const own = {};
    for (const mood of MOODS) {
      const ext = EXTS.find((e) => files.has(`${mood}.${e}`));
      if (ext) own[mood] = `${mood}.${ext}`;
    }
    if (Object.keys(own).length) out[id] = own;
  }
  return out;
}
