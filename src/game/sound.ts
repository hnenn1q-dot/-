// Procedural warm wooden-marimba Web Audio SFX (zero external audio files)

class SoundEngine {
  private ctx: AudioContext | null = null;
  public muted = false;

  private ensureContext(): AudioContext | null {
    if (this.muted) return null;
    if (!this.ctx && typeof window !== 'undefined') {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext })
          .webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  private playTone(
    freq: number,
    duration: number,
    type: OscillatorType = 'triangle',
    gainLevel = 0.14,
    delay = 0,
    endFreq?: number,
  ): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (endFreq) {
      osc.frequency.exponentialRampToValueAtTime(endFreq, now + duration);
    }
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(gainLevel, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  public tap(): void {
    this.playTone(520, 0.09, 'sine', 0.1, 0, 620);
  }

  public select(): void {
    this.playTone(440, 0.12, 'triangle', 0.12, 0);
    this.playTone(660, 0.16, 'triangle', 0.12, 0.07);
  }

  public jump(): void {
    this.playTone(250, 0.18, 'sine', 0.12, 0, 520);
  }

  public coin(): void {
    this.playTone(880, 0.12, 'sine', 0.12, 0);
    this.playTone(1318, 0.2, 'sine', 0.11, 0.06);
  }

  public star(): void {
    this.playTone(587.3, 0.14, 'triangle', 0.14, 0);
    this.playTone(784.0, 0.16, 'triangle', 0.14, 0.07);
    this.playTone(1046.5, 0.28, 'sine', 0.14, 0.14);
  }

  public signChange(): void {
    this.playTone(493.9, 0.12, 'sine', 0.09, 0, 587.3);
  }

  public celebrate(): void {
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((n, idx) => {
      this.playTone(n, 0.26, 'triangle', 0.14, idx * 0.085);
    });
  }

  public gentleTryAgain(): void {
    this.playTone(349.2, 0.16, 'sine', 0.1, 0);
    this.playTone(392.0, 0.18, 'sine', 0.1, 0.1);
  }
}

export const sound = new SoundEngine();
