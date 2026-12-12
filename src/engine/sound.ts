/**
 * 五声音阶（D 大调五声：D4 E4 F#4 A4 B4 D5 E5 F#5 A5）程序化治愈音效引擎
 * 灵感源自《光遇 Sky》与《风之旅人 Journey》：每一次呼唤、振翅、踩菇、奇遇都能奏出空灵和声
 */
const PENTATONIC = [293.66, 329.63, 369.99, 440.0, 493.88, 587.33, 659.25, 739.99, 880.0];

class SkySoundscape {
  private ctx: AudioContext | null = null;
  private muted = false;
  private honkStep = 0;

  private ensure(): AudioContext | null {
    if (this.muted) return null;
    if (!this.ctx && typeof window !== 'undefined') {
      const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (AC) this.ctx = new AC();
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  setMuted(m: boolean) {
    this.muted = m;
  }

  /** 光之子标志性水晶呼唤（Honk / Call） */
  playHonk() {
    const ctx = this.ensure();
    if (!ctx) return;
    const now = ctx.currentTime;
    const base = PENTATONIC[3 + (this.honkStep++ % 5)];

    [1, 2, 1.5].forEach((mult, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = idx === 0 ? 'sine' : 'triangle';
      osc.frequency.setValueAtTime(base * mult * 0.96, now);
      osc.frequency.exponentialRampToValueAtTime(base * mult, now + 0.08);
      osc.frequency.exponentialRampToValueAtTime(base * mult * 0.985, now + 0.65);

      const amp = idx === 0 ? 0.19 : idx === 1 ? 0.08 : 0.05;
      gain.gain.setValueAtTime(0.0008, now);
      gain.gain.linearRampToValueAtTime(amp, now + 0.035);
      gain.gain.exponentialRampToValueAtTime(0.0008, now + 0.72);
      osc.connect(gain).connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.75);
    });
  }

  /** 先灵 / 旅人 / 巨型光鳐的温柔回声应答 */
  playSpiritEcho(delaySec = 0.28) {
    const ctx = this.ensure();
    if (!ctx) return;
    const t0 = ctx.currentTime + delaySec;
    [587.33, 880.0, 1174.66].forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      const t = t0 + idx * 0.09;
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.0008, t);
      gain.gain.linearRampToValueAtTime(0.11, t + 0.05);
      gain.gain.exponentialRampToValueAtTime(0.0008, t + 0.9);
      osc.connect(gain).connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.95);
    });
  }

  /** 斗篷振翅起飞声 */
  playWingFlap(level = 0) {
    const ctx = this.ensure();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    const f = PENTATONIC[Math.min(PENTATONIC.length - 1, 2 + (level % 6))];
    osc.frequency.setValueAtTime(f * 0.75, now);
    osc.frequency.exponentialRampToValueAtTime(f * 1.15, now + 0.16);
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.11, now + 0.03);
    gain.gain.exponentialRampToValueAtTime(0.0008, now + 0.24);
    osc.connect(gain).connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.26);
  }

  /** 收集失落光翼天籁竖琴琶音 */
  playWingCollect() {
    const ctx = this.ensure();
    if (!ctx) return;
    const now = ctx.currentTime;
    [440, 587.33, 739.99, 880, 1174.66].forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      const t = now + i * 0.08;
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.001, t);
      gain.gain.linearRampToValueAtTime(0.13, t + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0008, t + 0.75);
      osc.connect(gain).connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.8);
    });
  }

  /** 触发奇遇宏大空灵圣咏和弦 */
  playEncounterChord() {
    const ctx = this.ensure();
    if (!ctx) return;
    const now = ctx.currentTime;
    [293.66, 440.0, 587.33, 739.99, 880.0].forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = i % 2 === 0 ? 'sine' : 'triangle';
      const t = now + i * 0.07;
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.001, t);
      gain.gain.linearRampToValueAtTime(0.1, t + 0.14);
      gain.gain.exponentialRampToValueAtTime(0.0008, t + 1.55);
      osc.connect(gain).connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 1.65);
    });
  }

  /** 发光蘑菇弹射卡林巴清音 */
  playMushroomBoing() {
    const ctx = this.ensure();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(240, now);
    osc.frequency.exponentialRampToValueAtTime(620, now + 0.18);
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.17, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0008, now + 0.34);
    osc.connect(gain).connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.36);
  }

  /** 轻柔草地或浅水脚步声 */
  playStep(inWater: boolean) {
    const ctx = this.ensure();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(inWater ? 520 + Math.random() * 140 : 120 + Math.random() * 40, now);
    osc.frequency.exponentialRampToValueAtTime(inWater ? 280 : 65, now + 0.06);
    gain.gain.setValueAtTime(inWater ? 0.055 : 0.032, now);
    gain.gain.exponentialRampToValueAtTime(0.0008, now + 0.07);
    osc.connect(gain).connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.08);
  }

  /** 东京 24H 便利店标志性迎宾门铃旋律 (FamilyMart-style warm chime!) */
  playKonbiniChime() {
    const ctx = this.ensure();
    if (!ctx) return;
    const now = ctx.currentTime;
    const notes = [739.99, 587.33, 440.0, 587.33, 659.25, 880.0];
    notes.forEach((f, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      const t = now + i * 0.14;
      osc.frequency.setValueAtTime(f, t);
      gain.gain.setValueAtTime(0.001, t);
      gain.gain.linearRampToValueAtTime(0.11, t + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0008, t + 0.36);
      osc.connect(gain).connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.38);
    });
  }

  /** 自动贩卖机投币出罐声 */
  playVendingDrop() {
    const ctx = this.ensure();
    if (!ctx) return;
    const now = ctx.currentTime;
    [1318.5, 1760.0, 240.0].forEach((f, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = i < 2 ? 'sine' : 'triangle';
      const t = now + i * 0.1;
      osc.frequency.setValueAtTime(f, t);
      gain.gain.setValueAtTime(0.12, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.16);
      osc.connect(gain).connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.18);
    });
  }

  /** 纽约黄色出租车清脆双响喇叭 BEEP-BEEP! */
  playTaxiHorn() {
    const ctx = this.ensure();
    if (!ctx) return;
    const now = ctx.currentTime;
    [0, 0.18].forEach((offset) => {
      [440, 554.37].forEach((freq) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sawtooth';
        const t = now + offset;
        osc.frequency.setValueAtTime(freq, t);
        gain.gain.setValueAtTime(0.001, t);
        gain.gain.linearRampToValueAtTime(0.06, t + 0.015);
        gain.gain.exponentialRampToValueAtTime(0.001, t + 0.14);
        osc.connect(gain).connect(ctx.destination);
        osc.start(t);
        osc.stop(t + 0.15);
      });
    });
  }

  /** 风元素浮空涡流 / 烟花绽放空灵魔法音 */
  playMagicCast(pitch = 1.0) {
    const ctx = this.ensure();
    if (!ctx) return;
    const now = ctx.currentTime;
    [329.63, 493.88, 659.25, 987.77].forEach((f, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      const t = now + i * 0.055;
      osc.frequency.setValueAtTime(f * pitch * 0.85, t);
      osc.frequency.exponentialRampToValueAtTime(f * pitch * 1.12, t + 0.35);
      gain.gain.setValueAtTime(0.001, t);
      gain.gain.linearRampToValueAtTime(0.09, t + 0.04);
      gain.gain.exponentialRampToValueAtTime(0.0008, t + 0.55);
      osc.connect(gain).connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.58);
    });
  }
}

export const sound = new SkySoundscape();
