import './ui/style.css';
import { setVolumes, unlockAudio } from './audio/synth.ts';
import { initVoice } from './audio/voice.ts';
import { loadManifest } from './characters/portrait.ts';
import { profileStore } from './store/profile.ts';
import type { Room } from './store/rooms.ts';
import { Lobby, settingsDialog } from './ui/lobby.ts';
import { Table } from './ui/table.ts';

const root = document.querySelector<HTMLElement>('#app')!;
let screen: { el: HTMLElement; destroy(): void } | null = null;

function show(next: { el: HTMLElement; destroy(): void }): void {
  screen?.destroy();
  screen = next;
  root.replaceChildren(next.el);
}
function openLobby(): void {
  show(new Lobby(openTable));
}
function openTable(room: Room): void {
  const table = new Table(room, openLobby, () => table.el.append(settingsDialog(() => table.applyCounterSetting())));
  show(table);
  // 只供 E2E 檢查特效與情境，正常開啟不會掛上
  if (new URLSearchParams(location.search).has('e2e')) Object.assign(window, { __table: table });
  void table.start();
}

const { settings } = profileStore().data;
setVolumes(settings.sfx, settings.music);
initVoice(settings.voice);
// 瀏覽器規定要有使用者手勢才能發聲
for (const ev of ['pointerdown', 'keydown'] as const) addEventListener(ev, unlockAudio, { capture: true });
void loadManifest().finally(openLobby);
