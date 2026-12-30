/* Audio — 100% offline procedural Web Audio synthesizer
   Produces tactile workbench audio cues (solder snap, wire cut, multimeter beep,
   authentic BLHeli ESC startup tones, smoke stopper trip, and magic smoke fault alarm)
   with zero external media files or network requests. */

class BenchAudioEngine {
  private ctx: AudioContext | null = null;
  private muted = false;

  private ensureContext(): AudioContext | null {
    if (this.muted || typeof window === 'undefined') return null;
    if (!this.ctx) {
      const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!Ctor) return null;
      this.ctx = new Ctor();
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    return this.ctx;
  }

  setMuted(muted: boolean): void {
    this.muted = muted;
  }

  isMuted(): boolean {
    return this.muted;
  }

  private playTone(
    freq: number,
    durationSec: number,
    type: OscillatorType = 'sine',
    gainPeak = 0.08,
    delaySec = 0,
  ): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime + delaySec;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(gainPeak, now + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + durationSec);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + durationSec + 0.02);
  }

  playPadSelect(): void {
    this.playTone(680, 0.055, 'triangle', 0.06);
  }

  playSolderSnap(): void {
    this.playTone(520, 0.05, 'triangle', 0.07, 0);
    this.playTone(880, 0.07, 'sine', 0.07, 0.045);
  }

  playWireCut(): void {
    this.playTone(340, 0.06, 'sawtooth', 0.05, 0);
    this.playTone(210, 0.07, 'triangle', 0.05, 0.04);
  }

  playContinuityPass(): void {
    this.playTone(1046, 0.07, 'sine', 0.06, 0);
    this.playTone(1318, 0.1, 'sine', 0.06, 0.09);
  }

  playContinuityShortBeep(): void {
    // Classic loud 2.4kHz multimeter continuity dead-short beep
    this.playTone(2400, 0.42, 'square', 0.065, 0);
  }

  playEscStartupChime(): void {
    // Authentic BLHeli/AM32 3-tone rising startup + 2-tone FC armed-ready chirp
    this.playTone(1046, 0.09, 'square', 0.045, 0.0);
    this.playTone(1318, 0.09, 'square', 0.045, 0.1);
    this.playTone(1568, 0.12, 'square', 0.045, 0.2);
    this.playTone(1174, 0.08, 'sine', 0.05, 0.38);
    this.playTone(1760, 0.14, 'sine', 0.055, 0.48);
  }

  playSmokeStopperTrip(): void {
    // Relay click + two rapid amber protection beeps
    this.playTone(180, 0.04, 'square', 0.07, 0);
    this.playTone(880, 0.09, 'triangle', 0.07, 0.06);
    this.playTone(620, 0.14, 'triangle', 0.07, 0.17);
  }

  playMagicSmokeFault(): void {
    // Harsh short-circuit buzz + descending alarm
    this.playTone(150, 0.28, 'sawtooth', 0.09, 0);
    this.playTone(440, 0.16, 'square', 0.06, 0.06);
    this.playTone(220, 0.26, 'sawtooth', 0.08, 0.22);
  }

  playLevelComplete(): void {
    this.playTone(523.25, 0.1, 'triangle', 0.07, 0.0);
    this.playTone(659.25, 0.1, 'triangle', 0.07, 0.1);
    this.playTone(783.99, 0.12, 'triangle', 0.07, 0.2);
    this.playTone(1046.5, 0.24, 'triangle', 0.08, 0.32);
  }
}

export const benchAudio = new BenchAudioEngine();
