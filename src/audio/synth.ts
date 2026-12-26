/**
 * Web Audio 程式化音效與音樂。沒有任何音檔。
 * AudioContext 在第一次使用者手勢後才建立，避免瀏覽器自動播放警告。
 */
type Ctx = AudioContext;

let ctx: Ctx | null = null;
let sfxBus: GainNode;
let musicBus: GainNode;
let noise: AudioBuffer;
let sfxVol = 0.8;
let musicVol = 0.35;

export function unlockAudio(): void {
  if (ctx) {
    if (ctx.state === 'suspended') void ctx.resume();
    return;
  }
  if (typeof AudioContext === 'undefined') return;
  ctx = new AudioContext();
  const comp = ctx.createDynamicsCompressor();
  comp.threshold.value = -14;
  comp.ratio.value = 5;
  comp.connect(ctx.destination);
  sfxBus = ctx.createGain();
  sfxBus.gain.value = sfxVol;
  sfxBus.connect(comp);
  musicBus = ctx.createGain();
  musicBus.gain.value = musicVol * 0.5;
  musicBus.connect(comp);
  noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
  const d = noise.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  scheduleMusic();
}

export function setVolumes(sfx: number, music: number): void {
  sfxVol = sfx;
  musicVol = music;
  if (!ctx) return;
  sfxBus.gain.setTargetAtTime(sfx, ctx.currentTime, 0.03);
  musicBus.gain.setTargetAtTime(music * 0.5, ctx.currentTime, 0.1);
}

function env(at: number, peak: number, attack: number, decay: number, out: AudioNode = sfxBus): GainNode {
  const g = ctx!.createGain();
  g.gain.setValueAtTime(0.0001, at);
  g.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak), at + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, at + attack + decay);
  g.connect(out);
  return g;
}

function tone(freq: number, at: number, dur: number, peak: number, type: OscillatorType = 'sine', to?: number, out?: AudioNode): void {
  const o = ctx!.createOscillator();
  o.type = type;
  o.frequency.setValueAtTime(freq, at);
  if (to) o.frequency.exponentialRampToValueAtTime(to, at + dur);
  o.connect(env(at, peak, 0.004, dur, out));
  o.start(at);
  o.stop(at + dur + 0.06);
}

function hiss(at: number, dur: number, peak: number, type: BiquadFilterType, from: number, to = from, q = 1, attack = 0.002): void {
  const s = ctx!.createBufferSource();
  s.buffer = noise;
  s.loop = true;
  const f = ctx!.createBiquadFilter();
  f.type = type;
  f.Q.value = q;
  f.frequency.setValueAtTime(from, at);
  f.frequency.exponentialRampToValueAtTime(to, at + dur);
  s.connect(f);
  f.connect(env(at, peak, attack, dur));
  s.start(at, Math.random());
  s.stop(at + dur + attack + 0.05);
}

/** 撥弦：兩個略為失諧的三角波 + 泛音，近似揚琴 */
function pluck(freq: number, at: number, dur: number, peak: number, out?: AudioNode): void {
  tone(freq, at, dur, peak, 'triangle', undefined, out);
  tone(freq * 1.004, at, dur * 0.8, peak * 0.5, 'triangle', undefined, out);
  tone(freq * 2.01, at, dur * 0.4, peak * 0.35, 'sine', undefined, out);
  tone(freq * 4.02, at, dur * 0.12, peak * 0.2, 'sine', undefined, out);
}

/** 五聲音階（D 調）第 n 級 */
const PENTA = [0, 2, 4, 7, 9];
const degree = (n: number, base = 293.66): number =>
  base * 2 ** (Math.floor(n / 5) + PENTA[((n % 5) + 5) % 5]! / 12);

function boom(at: number, size = 1): void {
  hiss(at, 1.3 * size, 0.9, 'lowpass', 2600, 60, 0.8);
  hiss(at, 0.12, 0.8, 'highpass', 1800, 900);
  tone(150, at, 0.9 * size, 0.95, 'sine', 28);
  tone(82, at + 0.02, 0.7 * size, 0.5, 'triangle', 30);
  for (let i = 0; i < 6; i++) hiss(at + 0.18 + i * 0.09 * Math.random() * 2, 0.08, 0.16, 'bandpass', 900 + Math.random() * 2400, 500, 3);
}

const SOUNDS = {
  deal: (t: number) => {
    hiss(t, 0.05, 0.32, 'bandpass', 4200, 2200, 1.4);
    tone(1900 + Math.random() * 300, t, 0.02, 0.05, 'triangle');
  },
  select: (t: number) => tone(880, t, 0.05, 0.12, 'triangle', 1180),
  unselect: (t: number) => tone(980, t, 0.05, 0.09, 'triangle', 660),
  click: (t: number) => { tone(520, t, 0.05, 0.16, 'triangle', 390); hiss(t, 0.02, 0.1, 'highpass', 3000); },
  play: (t: number) => {
    hiss(t, 0.09, 0.6, 'bandpass', 1700, 700, 0.8);
    tone(190, t, 0.12, 0.55, 'sine', 80);
    hiss(t + 0.012, 0.03, 0.28, 'highpass', 4200);
  },
  pass: (t: number) => { tone(330, t, 0.09, 0.22, 'sine', 210); tone(250, t + 0.09, 0.1, 0.16, 'sine', 170); },
  call: (t: number) => [0, 2, 4].forEach((n, i) => pluck(degree(n), t + i * 0.07, 0.35, 0.22)),
  rob: (t: number) => { hiss(t, 0.14, 0.3, 'bandpass', 800, 3400, 2); [2, 4, 7].forEach((n, i) => pluck(degree(n), t + 0.06 + i * 0.06, 0.35, 0.26)); },
  double: (t: number) => { [5, 7, 9, 12].forEach((n, i) => pluck(degree(n), t + i * 0.055, 0.4, 0.22)); tone(110, t, 0.3, 0.3, 'triangle', 90); },
  straight: (t: number) => [0, 1, 2, 3, 4, 5, 7].forEach((n, i) => pluck(degree(n + 2), t + i * 0.05, 0.3, 0.2)),
  pairs: (t: number) => [0, 2, 1, 3, 2, 4].forEach((n, i) => pluck(degree(n + 4), t + i * 0.06, 0.28, 0.2)),
  plane: (t: number) => {
    // 螺旋槳由遠而近再遠去
    const o = ctx!.createOscillator();
    const lfo = ctx!.createOscillator();
    const lg = ctx!.createGain();
    const f = ctx!.createBiquadFilter();
    const g = ctx!.createGain();
    o.type = 'sawtooth';
    o.frequency.setValueAtTime(96, t);
    o.frequency.linearRampToValueAtTime(124, t + 0.7);
    o.frequency.linearRampToValueAtTime(70, t + 1.6);
    lfo.frequency.value = 27;
    lg.gain.value = 14;
    lfo.connect(lg).connect(o.frequency);
    f.type = 'lowpass';
    f.frequency.setValueAtTime(400, t);
    f.frequency.linearRampToValueAtTime(1500, t + 0.75);
    f.frequency.linearRampToValueAtTime(260, t + 1.6);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(0.34, t + 0.75);
    g.gain.linearRampToValueAtTime(0.0001, t + 1.65);
    o.connect(f).connect(g).connect(sfxBus);
    o.start(t); lfo.start(t); o.stop(t + 1.7); lfo.stop(t + 1.7);
    hiss(t, 1.2, 0.14, 'bandpass', 500, 1800, 0.7, 0.4);
  },
  bomb: (t: number) => { tone(1500, t, 0.24, 0.16, 'square', 300); boom(t + 0.24); },
  rocket: (t: number) => {
    hiss(t, 1.0, 0.5, 'bandpass', 300, 4200, 1.2, 0.25);
    tone(180, t, 1.05, 0.2, 'sawtooth', 1500);
    boom(t + 1.05, 1.35);
    [7, 9, 10, 12, 14].forEach((n, i) => pluck(degree(n), t + 1.3 + i * 0.09, 0.7, 0.16));
  },
  alarm: (t: number) => [0, 0.16].forEach((d) => { tone(1040, t + d, 0.09, 0.2, 'square'); tone(1560, t + d, 0.07, 0.07, 'sine'); }),
  tick: (t: number) => tone(1350, t, 0.03, 0.12, 'square'),
  coin: (t: number) => [0, 0.05, 0.11, 0.18].forEach((d, i) => { tone(2100 + i * 190, t + d, 0.22, 0.11, 'sine'); tone(3150 + i * 280, t + d, 0.12, 0.05, 'sine'); }),
  spring: (t: number) => { for (let i = 0; i < 14; i++) pluck(degree(5 + ((i * 3) % 11)), t + i * 0.075, 0.7, 0.13); hiss(t, 1.2, 0.08, 'highpass', 5000, 9000, 1, 0.5); },
  win: (t: number) => {
    // 原創短號角：上行分解和弦 → 停頓 → 主音齊奏
    const seq: [number, number, number][] = [[0, 0, 0.16], [2, 0.14, 0.16], [4, 0.28, 0.16], [5, 0.42, 0.34], [4, 0.72, 0.14], [5, 0.86, 0.14], [7, 1.0, 0.9]];
    for (const [n, d, len] of seq) {
      tone(degree(n), t + d, len, 0.2, 'sawtooth', undefined, brass(t + d, len));
      pluck(degree(n + 5), t + d, len + 0.2, 0.14);
    }
    [0, 2, 4].forEach((n) => tone(degree(n - 5), t + 1.0, 0.95, 0.12, 'triangle'));
    hiss(t + 1.0, 0.7, 0.16, 'highpass', 6000, 3000);
    tone(98, t + 1.0, 0.4, 0.5, 'sine', 52);
  },
  lose: (t: number) => [4, 3, 1, 0].forEach((n, i) => pluck(degree(n - 3), t + i * 0.22, 0.7, 0.24)),
};
export type SoundName = keyof typeof SOUNDS;

function brass(at: number, len: number): AudioNode {
  const f = ctx!.createBiquadFilter();
  f.type = 'lowpass';
  f.frequency.setValueAtTime(500, at);
  f.frequency.linearRampToValueAtTime(2600, at + Math.min(0.09, len));
  f.connect(sfxBus);
  return f;
}

export function sound(name: SoundName): void {
  if (!ctx || ctx.state !== 'running' || sfxVol <= 0) return;
  SOUNDS[name](ctx.currentTime + 0.005);
}

// ───────── 生成式背景音樂：五聲音階隨機漫步，每四小節回到主音 ─────────

let mood: 'lobby' | 'table' | 'tense' = 'lobby';
export function setMusicMood(m: typeof mood): void {
  mood = m;
}

function scheduleMusic(): void {
  let next = ctx!.currentTime + 0.4;
  let beat = 0;
  let note = 5;
  const pump = (): void => {
    if (!ctx) return;
    // 分頁進背景時計時器被節流；回來後直接接續，不補播積欠的音
    if (next < ctx.currentTime) next = ctx.currentTime + 0.1;
    while (next < ctx.currentTime + 0.6) {
      const len = mood === 'lobby' ? 0.42 : mood === 'table' ? 0.36 : 0.27;
      if (musicVol > 0 && ctx.state === 'running') {
        const strong = beat % 8 === 0;
        if (strong) {
          const root = [0, 3, 1, 4][Math.floor(beat / 8) % 4]!;
          tone(degree(root - 10), next, len * 6, 0.16, 'triangle', undefined, musicBus);
          tone(degree(root - 5), next, len * 5, 0.08, 'sine', undefined, musicBus);
        }
        if (beat % 32 === 0) note = 5;
        else note = Math.max(1, Math.min(12, note + [-2, -1, -1, 1, 1, 2][Math.floor(Math.random() * 6)]!));
        if (strong || Math.random() < 0.62) pluck(degree(note), next, len * 2.6, 0.1, musicBus);
        if (mood === 'tense' && beat % 2 === 0) tone(73.4, next, 0.12, 0.16, 'sine', 50, musicBus);
      }
      beat++;
      next += len;
    }
  };
  setInterval(pump, 180);
}
