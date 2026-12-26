class SoundEngine {
  private ctx: AudioContext | null = null;
  private volume = 0.65;
  private muted = false;

  public configure(volume: number, muted: boolean) {
    this.volume = Math.max(0, Math.min(1, volume));
    this.muted = muted;
  }

  private ensureContext(): AudioContext | null {
    if (this.muted || this.volume <= 0.01) return null;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  public unlock() {
    this.ensureContext();
  }

  private tone(
    freq: number,
    endFreq: number,
    duration: number,
    type: OscillatorType,
    gainScale: number,
    delay = 0,
  ) {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    osc.frequency.exponentialRampToValueAtTime(Math.max(40, endFreq), now + duration);

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(this.volume * gainScale, now + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  public playUiClick() {
    this.tone(520, 380, 0.055, 'triangle', 0.06);
  }

  public playJump() {
    this.tone(180, 420, 0.14, 'sine', 0.09);
  }

  public playLand() {
    this.tone(120, 52, 0.11, 'triangle', 0.08);
  }

  public playRelic() {
    this.tone(587.33, 587.33, 0.22, 'sine', 0.12, 0);
    this.tone(880, 880, 0.28, 'sine', 0.11, 0.065);
    this.tone(1174.66, 1174.66, 0.36, 'triangle', 0.08, 0.13);
  }

  public playShrine() {
    this.tone(220, 440, 0.35, 'triangle', 0.11, 0);
    this.tone(329.63, 659.25, 0.42, 'sine', 0.09, 0.08);
    this.tone(523.25, 1046.5, 0.45, 'sine', 0.07, 0.16);
  }

  public playRotate() {
    this.tone(310, 480, 0.08, 'triangle', 0.09);
    this.tone(620, 540, 0.07, 'sine', 0.05, 0.04);
  }

  public playPulse() {
    this.tone(190, 58, 0.34, 'sawtooth', 0.09);
    this.tone(420, 120, 0.22, 'sine', 0.08);
  }

  public playSpawn() {
    this.tone(340, 510, 0.09, 'sine', 0.07);
  }

  public playImpact(strength = 0.5) {
    const s = Math.max(0.15, Math.min(1, strength));
    this.tone(140 * (0.85 + s * 0.3), 48, 0.09, 'triangle', 0.06 * s);
  }

  public playPing() {
    this.tone(698.46, 880, 0.16, 'sine', 0.09);
    this.tone(1046.5, 1046.5, 0.22, 'sine', 0.06, 0.09);
  }

  public playVictory() {
    this.tone(392, 392, 0.35, 'triangle', 0.11, 0);
    this.tone(493.88, 493.88, 0.35, 'triangle', 0.11, 0.1);
    this.tone(587.33, 587.33, 0.4, 'sine', 0.11, 0.2);
    this.tone(783.99, 783.99, 0.65, 'sine', 0.13, 0.3);
  }
}

export const soundEngine = new SoundEngine();
