/**
 * 圣诞钟琴八音盒 + 柔和弦乐铺底 + 魔法交互音效（全本地 WebAudio 实时合成）
 * 修复此前音量过小、未等待 AudioContext.resume() 及未自动解锁播放的问题
 */

const NOTE_FREQ: Record<string, number> = {
  G3: 196.0,
  A3: 220.0,
  B3: 246.94,
  C4: 261.63,
  D4: 293.66,
  E4: 329.63,
  F4: 349.23,
  G4: 392.0,
  A4: 440.0,
  B4: 493.88,
  C5: 523.25,
  D5: 587.33,
  E5: 659.25,
  F5: 698.46,
  G5: 783.99,
  A5: 880.0,
};

// [主旋律, 和弦伴奏数组, 拍数]
const MELODY: Array<[string | null, string[] | null, number]> = [
  // Jingle Bells (欢快经典开场)
  ['E5', ['C4', 'G4'], 1],
  ['E5', null, 1],
  ['E5', ['C4', 'G4'], 2],
  ['E5', ['C4', 'G4'], 1],
  ['E5', null, 1],
  ['E5', ['C4', 'G4'], 2],
  ['E5', ['C4', 'G4'], 1],
  ['G5', null, 1],
  ['C5', ['C4', 'E4'], 1.5],
  ['D5', null, 0.5],
  ['E5', ['C4', 'G4'], 3.5],
  [null, null, 0.5],

  ['F5', ['F4', 'A4'], 1],
  ['F5', null, 1],
  ['F5', ['F4', 'A4'], 1.5],
  ['F5', null, 0.5],
  ['F5', ['C4', 'G4'], 1],
  ['E5', null, 1],
  ['E5', ['C4', 'G4'], 1],
  ['E5', null, 0.5],
  ['E5', null, 0.5],
  ['E5', ['D4', 'G4'], 1],
  ['D5', null, 1],
  ['D5', ['G3', 'D4'], 1],
  ['E5', null, 1],
  ['D5', ['G3', 'B3'], 2],
  ['G5', ['G3', 'D4'], 2],

  ['E5', ['C4', 'G4'], 1],
  ['E5', null, 1],
  ['E5', ['C4', 'G4'], 2],
  ['E5', ['C4', 'G4'], 1],
  ['E5', null, 1],
  ['E5', ['C4', 'G4'], 2],
  ['E5', ['C4', 'G4'], 1],
  ['G5', null, 1],
  ['C5', ['C4', 'E4'], 1.5],
  ['D5', null, 0.5],
  ['E5', ['C4', 'G4'], 3.5],
  [null, null, 0.5],

  ['F5', ['F4', 'A4'], 1],
  ['F5', null, 1],
  ['F5', ['F4', 'A4'], 1.5],
  ['F5', null, 0.5],
  ['F5', ['C4', 'G4'], 1],
  ['E5', null, 1],
  ['E5', ['C4', 'G4'], 1],
  ['E5', null, 0.5],
  ['E5', null, 0.5],
  ['G5', ['G3', 'D4'], 1],
  ['G5', null, 1],
  ['F5', ['G3', 'B3'], 1],
  ['D5', null, 1],
  ['C5', ['C4', 'E4', 'G4'], 3],
  [null, null, 1],

  // We Wish You a Merry Christmas
  ['G4', ['C4', 'E4'], 1],
  ['C5', ['C4', 'G4'], 1],
  ['C5', null, 0.5],
  ['D5', null, 0.5],
  ['C5', null, 0.5],
  ['B4', null, 0.5],
  ['A4', ['F4', 'C5'], 1],
  ['A4', null, 1],
  ['A4', null, 1],
  ['D5', ['G3', 'D4'], 1],
  ['D5', null, 0.5],
  ['E5', null, 0.5],
  ['D5', null, 0.5],
  ['C5', null, 0.5],
  ['B4', ['G3', 'D4'], 1],
  ['G4', null, 1],
  ['G4', null, 1],
  ['E5', ['A3', 'E4'], 1],
  ['E5', null, 0.5],
  ['F5', null, 0.5],
  ['E5', null, 0.5],
  ['D5', null, 0.5],
  ['C5', ['F4', 'A4'], 1],
  ['A4', null, 1],
  ['G4', null, 0.5],
  ['G4', null, 0.5],
  ['A4', ['D4', 'F4'], 1],
  ['D5', ['G3', 'D4'], 1],
  ['B4', null, 1],
  ['C5', ['C4', 'E4', 'G4'], 3],
  [null, null, 1.5],
];

type StateListener = (playing: boolean) => void;

class ChristmasMusicBox {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private wetBus: GainNode | null = null;
  private timer: number | null = null;
  private stepIndex = 0;
  private running = false;
  private userMuted = false;
  private listeners = new Set<StateListener>();

  public subscribe(fn: StateListener): () => void {
    this.listeners.add(fn);
    return () => {
      this.listeners.delete(fn);
    };
  }

  private emit() {
    const active = this.isPlaying();
    this.listeners.forEach((fn) => fn(active));
  }

  public isPlaying(): boolean {
    return this.running && this.ctx?.state === 'running';
  }

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return null;

    if (!this.ctx) {
      this.ctx = new AudioCtx();

      // 压缩器防破音，同时保证清晰响亮
      const compressor = this.ctx.createDynamicsCompressor();
      compressor.threshold.value = -14;
      compressor.knee.value = 18;
      compressor.ratio.value = 4;
      compressor.attack.value = 0.005;
      compressor.release.value = 0.15;

      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = 0.58;

      // 梦幻立体声延迟混响通道
      const delay = this.ctx.createDelay(1.0);
      delay.delayTime.value = 0.28;
      const feedback = this.ctx.createGain();
      feedback.gain.value = 0.34;
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 2600;
      const wetGain = this.ctx.createGain();
      wetGain.gain.value = 0.38;

      this.wetBus = this.ctx.createGain();
      this.wetBus.gain.value = 1.0;

      this.wetBus.connect(delay);
      delay.connect(filter);
      filter.connect(feedback);
      feedback.connect(delay);
      filter.connect(wetGain);

      this.masterGain.connect(compressor);
      wetGain.connect(compressor);
      compressor.connect(this.ctx.destination);

      this.ctx.onstatechange = () => {
        if (this.ctx?.state === 'running' && this.running && this.timer === null) {
          this.scheduleNext();
        }
        this.emit();
      };
    }
    return this.ctx;
  }

  /**
   * 启动圣诞八音盒；若受浏览器自动播放策略拦截则返回 false，并在用户首次交互时解锁
   */
  public async start(fromUserGesture = false): Promise<boolean> {
    if (fromUserGesture) {
      this.userMuted = false;
    }
    if (this.userMuted) return false;

    const ctx = this.ensureContext();
    if (!ctx) return false;

    this.running = true;

    try {
      if (ctx.state === 'suspended') {
        await ctx.resume();
      }
      // iOS Safari / 微信内置浏览器需要播放一个 1 采样静音 buffer 以彻底唤醒硬件音频输出
      const silentBuf = ctx.createBuffer(1, 1, 22050);
      const src = ctx.createBufferSource();
      src.buffer = silentBuf;
      src.connect(ctx.destination);
      src.start(0);
    } catch {
      // 浏览器拦截了无交互自动播放，等待后续手势解锁
    }

    if (ctx.state === 'running') {
      if (this.timer === null) {
        this.scheduleNext();
      }
      this.emit();
      return true;
    }

    this.emit();
    return false;
  }

  /**
   * 仅当用户尚未手动静音时，由首次点击/按键/拖拽触发解锁
   */
  public async unlockOnInteraction(): Promise<boolean> {
    if (this.userMuted) return false;
    if (this.isPlaying()) return true;
    return this.start(false);
  }

  public stop(byUser = true) {
    if (byUser) {
      this.userMuted = true;
    }
    this.running = false;
    if (this.timer !== null) {
      window.clearTimeout(this.timer);
      this.timer = null;
    }
    this.emit();
  }

  /**
   * 烟花绽放清脆音效
   */
  public playFireworkSfx() {
    if (this.userMuted) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain || ctx.state !== 'running') return;

    const now = ctx.currentTime;
    // 1. 柔和礼花绽放低频闷响
    const boomOsc = ctx.createOscillator();
    boomOsc.type = 'sine';
    boomOsc.frequency.setValueAtTime(140, now);
    boomOsc.frequency.exponentialRampToValueAtTime(38, now + 0.35);

    const boomGain = ctx.createGain();
    boomGain.gain.setValueAtTime(0.0001, now);
    boomGain.gain.exponentialRampToValueAtTime(0.32, now + 0.015);
    boomGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.42);

    boomOsc.connect(boomGain);
    boomGain.connect(this.masterGain);
    boomOsc.start(now);
    boomOsc.stop(now + 0.45);

    // 2. 星光洒落闪烁风铃
    const sparkleNotes = [1046.5, 1318.5, 1568.0, 2093.0];
    sparkleNotes.forEach((f, idx) => {
      const startAt = now + 0.06 + idx * 0.055;
      this.playCelestaNote(f, 0.14, 0.65, startAt);
    });
  }

  /**
   * 聚拢 / 星云绽放魔法滑音音效
   */
  public playMagicChime(toTree: boolean) {
    if (this.userMuted) return;
    const ctx = this.ensureContext();
    if (!ctx || ctx.state !== 'running') return;

    const now = ctx.currentTime;
    const arp = toTree
      ? [523.25, 659.25, 783.99, 1046.5, 1318.5]
      : [1318.5, 1046.5, 783.99, 659.25, 523.25];
    arp.forEach((freq, i) => {
      this.playCelestaNote(freq, 0.16, 0.85, now + i * 0.055);
    });
  }

  private playCelestaNote(freq: number, volume: number, duration: number, startTime?: number) {
    if (!this.ctx || !this.masterGain || !this.wetBus) return;
    const now = startTime ?? this.ctx.currentTime;

    // 温暖基音（正弦波）
    const osc1 = this.ctx.createOscillator();
    osc1.type = 'sine';
    osc1.frequency.setValueAtTime(freq, now);

    // 明亮钟琴泛音（三角波 2x）
    const osc2 = this.ctx.createOscillator();
    osc2.type = 'triangle';
    osc2.frequency.setValueAtTime(freq * 2, now);

    // 晶莹高次泛音（3x 极短击键感）
    const osc3 = this.ctx.createOscillator();
    osc3.type = 'sine';
    osc3.frequency.setValueAtTime(freq * 3, now);

    const env1 = this.ctx.createGain();
    env1.gain.setValueAtTime(0.0001, now);
    env1.gain.linearRampToValueAtTime(volume, now + 0.012);
    env1.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    const env2 = this.ctx.createGain();
    env2.gain.setValueAtTime(0.0001, now);
    env2.gain.linearRampToValueAtTime(volume * 0.32, now + 0.008);
    env2.gain.exponentialRampToValueAtTime(0.0001, now + duration * 0.55);

    const env3 = this.ctx.createGain();
    env3.gain.setValueAtTime(0.0001, now);
    env3.gain.linearRampToValueAtTime(volume * 0.14, now + 0.005);
    env3.gain.exponentialRampToValueAtTime(0.0001, now + duration * 0.22);

    osc1.connect(env1);
    osc2.connect(env2);
    osc3.connect(env3);

    env1.connect(this.masterGain);
    env1.connect(this.wetBus);
    env2.connect(this.masterGain);
    env2.connect(this.wetBus);
    env3.connect(this.masterGain);

    osc1.start(now);
    osc2.start(now);
    osc3.start(now);
    osc1.stop(now + duration + 0.05);
    osc2.stop(now + duration * 0.6 + 0.05);
    osc3.stop(now + duration * 0.25 + 0.05);
  }

  private playWarmPad(freq: number, volume: number, duration: number) {
    if (!this.ctx || !this.masterGain || !this.wetBus) return;
    const now = this.ctx.currentTime;

    const osc = this.ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(freq, now);

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(680, now);

    const env = this.ctx.createGain();
    env.gain.setValueAtTime(0.0001, now);
    env.gain.linearRampToValueAtTime(volume, now + 0.14);
    env.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    osc.connect(filter);
    filter.connect(env);
    env.connect(this.masterGain);
    env.connect(this.wetBus);

    osc.start(now);
    osc.stop(now + duration + 0.08);
  }

  private scheduleNext() {
    if (!this.running || this.ctx?.state !== 'running') {
      this.timer = null;
      return;
    }

    const [note, chord, beats] = MELODY[this.stepIndex % MELODY.length];
    this.stepIndex += 1;

    const beatMs = 365;
    const durationSec = Math.max(1.15, (beats * beatMs) / 1000 + 0.85);

    if (note && NOTE_FREQ[note]) {
      this.playCelestaNote(NOTE_FREQ[note], 0.48, durationSec);
    }
    if (chord) {
      chord.forEach((cNote) => {
        if (NOTE_FREQ[cNote]) {
          this.playWarmPad(NOTE_FREQ[cNote], 0.13, durationSec * 1.25);
        }
      });
    }

    this.timer = window.setTimeout(() => {
      this.timer = null;
      this.scheduleNext();
    }, beats * beatMs);
  }
}

export const musicBox = new ChristmasMusicBox();
