/** 語音播報：只使用裝置內建（localService）的中文語音，雲端語音一律不用，確保離線。 */
let enabled = true;
let chosen: SpeechSynthesisVoice | null = null;

const rank = (v: SpeechSynthesisVoice): number => (/zh[-_]TW|Hant/i.test(v.lang) ? 3 : /zh[-_]CN|cmn/i.test(v.lang) ? 2 : 1);

function choose(): void {
  const pool = speechSynthesis.getVoices().filter((v) => v.localService && /^(zh|cmn|yue)/i.test(v.lang));
  chosen = pool.sort((a, b) => rank(b) - rank(a))[0] ?? null;
}

export function initVoice(on: boolean): void {
  enabled = on;
  if (typeof speechSynthesis === 'undefined') return;
  choose();
  speechSynthesis.addEventListener?.('voiceschanged', choose);
}

export function setVoice(on: boolean): void {
  enabled = on;
  if (!on && typeof speechSynthesis !== 'undefined') speechSynthesis.cancel();
}

export const voiceAvailable = (): boolean => chosen !== null;

/** pitch 讓三位玩家聽起來略有不同 */
export function announce(text: string, pitch = 1): void {
  if (!enabled || !chosen || typeof speechSynthesis === 'undefined') return;
  speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(text);
  u.voice = chosen;
  u.lang = chosen.lang;
  u.rate = 1.2;
  u.pitch = pitch;
  u.volume = 0.9;
  speechSynthesis.speak(u);
}
