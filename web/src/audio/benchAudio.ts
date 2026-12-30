/* Audio — 100% offline procedural Web Audio & brushless motor stator beep engine
   Synthesizes authentic BLHeli_S / BLHeli_32 / AM32 brushless motor stator tones
   (bandpass-filtered harmonic square waves that ring like physical 2306 motor bells)
   for realistic bench feedback and ear-based FPV fault identification:
     - 3 rising tones ONLY (do-re-mi): ESC powered, FC/DShot signal missing!
     - Full 5-tone BLHeli chime (do-re-mi ... low-HIGH!): ESC + FC + DShot signal OK!
     - Stuttered 2-phase buzz: Broken/partial motor phase lead!
     - DShot diagnostic error beeps: Non-critical UART/I2C/signal mismatch!
     - Smoke Stopper trip vs. Unprotected Magic Smoke arc/alarm! */

class BenchAudioEngine {
  private ctx: AudioContext | null = null;
  private muted = false;

  private ensureContext(): AudioContext | null {
    if (this.muted || typeof window === 'undefined') return null;
    if (!this.ctx) {
      const Ctor =
        window.AudioContext ??
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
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
    gain.gain.exponentialRampToValueAtTime(gainPeak, now + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + durationSec);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + durationSec + 0.02);
  }

  /* Audio — Brushless motor stator resonance voice
     Layers a slightly detuned square + triangle oscillator through a resonant
     bandpass filter (~2.2kHz) to emulate 3-phase copper windings ringing an
     aluminum 2306 bell. */
  private playMotorStatorNote(
    freq: number,
    durationSec: number,
    delaySec: number,
    gainPeak = 0.075,
  ): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime + delaySec;

    const osc1 = ctx.createOscillator();
    const osc2 = ctx.createOscillator();
    osc1.type = 'square';
    osc2.type = 'sawtooth';
    osc1.frequency.setValueAtTime(freq, now);
    osc2.frequency.setValueAtTime(freq * 1.004, now);

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(Math.min(3400, freq * 1.45), now);
    filter.Q.setValueAtTime(3.2, now);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(gainPeak, now + 0.006);
    gain.gain.setValueAtTime(gainPeak * 0.85, now + Math.max(0.01, durationSec - 0.015));
    gain.gain.exponentialRampToValueAtTime(0.0001, now + durationSec);

    osc1.connect(filter);
    osc2.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);

    osc1.start(now);
    osc2.start(now);
    osc1.stop(now + durationSec + 0.02);
    osc2.stop(now + durationSec + 0.02);
  }

  playPadSelect(): void {
    this.playTone(720, 0.05, 'triangle', 0.055);
  }

  playWaypointDrop(): void {
    this.playTone(540, 0.04, 'sine', 0.05);
    this.playTone(810, 0.045, 'triangle', 0.045, 0.03);
  }

  playSolderSnap(): void {
    this.playTone(520, 0.05, 'triangle', 0.065, 0);
    this.playTone(920, 0.075, 'sine', 0.065, 0.04);
  }

  playWireCut(): void {
    this.playTone(340, 0.055, 'sawtooth', 0.05, 0);
    this.playTone(210, 0.07, 'triangle', 0.05, 0.035);
  }

  playContinuityPass(): void {
    this.playTone(1046, 0.07, 'sine', 0.06, 0);
    this.playTone(1318, 0.1, 'sine', 0.06, 0.085);
  }

  playContinuityShortBeep(): void {
    // Classic loud 2.4kHz UNI-T UT136B+ multimeter continuity buzzer (< 50 Ohm)
    this.playTone(2400, 0.44, 'square', 0.065, 0);
  }

  /** Authentic brief 75ms capacitor charge chirp when probing healthy ESC BAT+/BAT- */
  playMeterCapChirp(): void {
    this.playTone(2400, 0.075, 'square', 0.055, 0);
  }

  /** Tactile rotary range switch detent click on UNI-T UT136B+ */
  playMeterDialClick(): void {
    this.playTone(320, 0.025, 'triangle', 0.05, 0);
  }

  /** Overload / LIVE circuit warning when Continuity/Ohm is touched to live LiPo */
  playMeterLiveWarning(): void {
    this.playTone(1950, 0.1, 'square', 0.065, 0);
    this.playTone(1500, 0.12, 'square', 0.065, 0.12);
    this.playTone(1950, 0.12, 'square', 0.065, 0.26);
  }

  /** Real FPV diagnostic: First 3 rising tones ONLY = ESC powered, but no FC/DShot signal! */
  playMotorEscOnlyBeeps(): void {
    this.playMotorStatorNote(1318.5, 0.095, 0.0, 0.075); // E6
    this.playMotorStatorNote(1568.0, 0.095, 0.11, 0.075); // G6
    this.playMotorStatorNote(2093.0, 0.13, 0.22, 0.08); // C7
  }

  /** Real FPV diagnostic: Full 5-tone BLHeli/AM32 startup = ESC power + FC DShot signal locked! */
  playMotorFullStartupBeeps(): void {
    // 3 rising ESC boot tones (do-re-mi)
    this.playMotorStatorNote(1318.5, 0.09, 0.0, 0.075);
    this.playMotorStatorNote(1568.0, 0.09, 0.1, 0.075);
    this.playMotorStatorNote(2093.0, 0.12, 0.2, 0.08);
    // Pause, then 2-tone FC DShot throttle-signal lock (low-HIGH!)
    this.playMotorStatorNote(1480.0, 0.12, 0.42, 0.08);
    this.playMotorStatorNote(2217.5, 0.24, 0.56, 0.085);
  }

  /** Real FPV diagnostic: Stuttered low-frequency motor coil buzz when a motor phase is open/miswired */
  playMotorPhaseFaultBuzz(): void {
    this.playMotorStatorNote(420, 0.07, 0.0, 0.085);
    this.playMotorStatorNote(360, 0.07, 0.09, 0.085);
    this.playMotorStatorNote(390, 0.07, 0.18, 0.085);
    this.playMotorStatorNote(310, 0.15, 0.28, 0.08);
  }

  /** Real FPV diagnostic: Betaflight DShot beacon / non-critical bus error beep code (UART/I2C/signal) */
  playDshotWarningBeeps(): void {
    // ESC boots (3 tones), then 3 rapid Betaflight error beeps alerting a bus/signal fault
    this.playMotorEscOnlyBeeps();
    this.playMotorStatorNote(1864.7, 0.07, 0.44, 0.075);
    this.playMotorStatorNote(1864.7, 0.07, 0.55, 0.075);
    this.playMotorStatorNote(1396.9, 0.16, 0.66, 0.075);
  }

  /** Manual DShot Motor Beacon test chirp (like Betaflight RX_LOST beacon) */
  playMotorBeaconChirp(): void {
    this.playMotorStatorNote(2093.0, 0.08, 0.0, 0.08);
    this.playMotorStatorNote(2637.0, 0.11, 0.1, 0.085);
  }

  playSmokeStopperTrip(): void {
    // Sharp relay click + 3 rapid amber safety protection beeps (ESC never boots!)
    this.playTone(170, 0.04, 'square', 0.08, 0);
    this.playTone(980, 0.07, 'triangle', 0.07, 0.06);
    this.playTone(740, 0.07, 'triangle', 0.07, 0.15);
    this.playTone(580, 0.14, 'triangle', 0.075, 0.24);
  }

  playMagicSmokeFault(): void {
    // Electrical short arc crackle + urgent descending fault alarm
    this.playTone(135, 0.28, 'sawtooth', 0.095, 0);
    this.playTone(520, 0.14, 'square', 0.065, 0.05);
    this.playTone(230, 0.28, 'sawtooth', 0.085, 0.21);
  }

  playLevelComplete(): void {
    this.playMotorStatorNote(1318.5, 0.09, 0.0, 0.065);
    this.playMotorStatorNote(1661.2, 0.09, 0.1, 0.065);
    this.playMotorStatorNote(1975.5, 0.1, 0.2, 0.07);
    this.playMotorStatorNote(2637.0, 0.24, 0.31, 0.075);
  }
}

export const benchAudio = new BenchAudioEngine();
