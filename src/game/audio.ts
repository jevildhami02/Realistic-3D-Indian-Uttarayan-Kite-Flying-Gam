/**
 * Procedural Web Audio synthesizer for KITE BATTLE.
 * Generates continuous rooftop wind, paper flutter, manjha string hum,
 * wooden firki clicks, khech whip whoosh, and kite-cut celebration audio.
 */
export class KiteAudio {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private windGain: GainNode | null = null;
  private windFilter: BiquadFilterNode | null = null;
  private flutterGain: GainNode | null = null;
  private flutterFilter: BiquadFilterNode | null = null;
  private stringOsc: OscillatorNode | null = null;
  private stringGain: GainNode | null = null;
  private reelCooldown = 0;
  private muted = false;
  private unlocked = false;

  public unlock(): void {
    if (this.unlocked) {
      if (this.ctx && this.ctx.state === 'suspended') {
        void this.ctx.resume().catch(() => {});
      }
      return;
    }

    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

    try {
      const ctx = new AudioCtx();
      this.ctx = ctx;

      const master = ctx.createGain();
      master.gain.value = this.muted ? 0 : 0.45;
      master.connect(ctx.destination);
      this.masterGain = master;

      // Create 3-second noise buffer for wind & paper flutter
      const sampleRate = ctx.sampleRate;
      const length = sampleRate * 3;
      const noiseBuffer = ctx.createBuffer(1, length, sampleRate);
      const data = noiseBuffer.getChannelData(0);
      let lastOut = 0;
      for (let i = 0; i < length; i++) {
        const white = Math.random() * 2 - 1;
        // Pinkish-brown noise smoothing for warm outdoor breeze
        data[i] = (lastOut + 0.04 * white) / 1.04;
        lastOut = data[i];
        data[i] *= 2.8;
      }

      // Wind loop
      const windSource = ctx.createBufferSource();
      windSource.buffer = noiseBuffer;
      windSource.loop = true;

      const windFilter = ctx.createBiquadFilter();
      windFilter.type = 'bandpass';
      windFilter.frequency.value = 340;
      windFilter.Q.value = 0.9;

      const windGain = ctx.createGain();
      windGain.gain.value = 0.12;

      windSource.connect(windFilter);
      windFilter.connect(windGain);
      windGain.connect(master);
      windSource.start();
      this.windFilter = windFilter;
      this.windGain = windGain;

      // Paper flutter loop (higher bandpass)
      const flutterSource = ctx.createBufferSource();
      flutterSource.buffer = noiseBuffer;
      flutterSource.loop = true;

      const flutterFilter = ctx.createBiquadFilter();
      flutterFilter.type = 'highpass';
      flutterFilter.frequency.value = 1400;

      const flutterGain = ctx.createGain();
      flutterGain.gain.value = 0.0;

      flutterSource.connect(flutterFilter);
      flutterFilter.connect(flutterGain);
      flutterGain.connect(master);
      flutterSource.start();
      this.flutterFilter = flutterFilter;
      this.flutterGain = flutterGain;

      // Manjha tension hum (soft harmonic tone under high tension)
      const stringOsc = ctx.createOscillator();
      stringOsc.type = 'triangle';
      stringOsc.frequency.value = 190;
      const stringFilter = ctx.createBiquadFilter();
      stringFilter.type = 'lowpass';
      stringFilter.frequency.value = 600;
      const stringGain = ctx.createGain();
      stringGain.gain.value = 0;

      stringOsc.connect(stringFilter);
      stringFilter.connect(stringGain);
      stringGain.connect(master);
      stringOsc.start();
      this.stringOsc = stringOsc;
      this.stringGain = stringGain;

      this.unlocked = true;
    } catch {
      // Audio unavailable in restricted context
    }
  }

  public setMuted(muted: boolean): void {
    this.muted = muted;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(muted ? 0 : 0.45, this.ctx.currentTime, 0.05);
    }
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public updateAmbient(
    dt: number,
    windSpeedKmh: number,
    tensionNorm: number,
    kiteSpeed: number,
    isReeling: boolean,
    isPlaying: boolean
  ): void {
    if (!this.ctx || !this.unlocked || this.muted) return;
    const t = this.ctx.currentTime;

    const windNorm = Math.min(1, Math.max(0.15, windSpeedKmh / 35));
    const targetWindGain = isPlaying ? 0.08 + windNorm * 0.16 : 0.05 + windNorm * 0.06;
    const targetWindFreq = 260 + windNorm * 520 + Math.min(200, kiteSpeed * 12);

    this.windGain?.gain.setTargetAtTime(targetWindGain, t, 0.12);
    this.windFilter?.frequency.setTargetAtTime(targetWindFreq, t, 0.12);

    const flutterLevel = isPlaying
      ? Math.min(0.09, Math.max(0, (kiteSpeed * 0.008 + windNorm * 0.025) * (0.4 + tensionNorm * 0.6)))
      : 0;
    this.flutterGain?.gain.setTargetAtTime(flutterLevel, t, 0.08);
    this.flutterFilter?.frequency.setTargetAtTime(1250 + tensionNorm * 1100, t, 0.08);

    // Subtle singing manjha when tension > 55%
    const singLevel = isPlaying && tensionNorm > 0.55 ? (tensionNorm - 0.55) * 0.1 : 0;
    this.stringGain?.gain.setTargetAtTime(singLevel, t, 0.06);
    this.stringOsc?.frequency.setTargetAtTime(185 + tensionNorm * 260, t, 0.08);

    // Wooden firki click cadence while reeling
    this.reelCooldown -= dt;
    if (isPlaying && isReeling && this.reelCooldown <= 0) {
      this.playReelClick();
      this.reelCooldown = 0.075;
    }
  }

  public playReelClick(): void {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'square';
    osc.frequency.setValueAtTime(520 + Math.random() * 140, t);
    osc.frequency.exponentialRampToValueAtTime(190, t + 0.028);
    gain.gain.setValueAtTime(0.045, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.032);
    osc.connect(gain);
    gain.connect(this.masterGain!);
    osc.start(t);
    osc.stop(t + 0.035);
  }

  public playTugWhoosh(): void {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(160, t);
    osc.frequency.exponentialRampToValueAtTime(520, t + 0.09);
    osc.frequency.exponentialRampToValueAtTime(130, t + 0.22);
    gain.gain.setValueAtTime(0.09, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.24);
    osc.connect(gain);
    gain.connect(this.masterGain!);
    osc.start(t);
    osc.stop(t + 0.25);
  }

  public playRingPass(): void {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime;
    const notes = [523.25, 659.25, 783.99]; // C5 E5 G5 bright breeze chime
    notes.forEach((freq, idx) => {
      if (!this.ctx || !this.masterGain) return;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'triangle';
      const start = t + idx * 0.045;
      osc.frequency.setValueAtTime(freq, start);
      gain.gain.setValueAtTime(0.001, start);
      gain.gain.linearRampToValueAtTime(0.11, start + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, start + 0.34);
      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start(start);
      osc.stop(start + 0.36);
    });
  }

  public playKiteCut(): void {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime;

    // Crisp manjha snap transient
    const snapOsc = this.ctx.createOscillator();
    const snapGain = this.ctx.createGain();
    snapOsc.type = 'sawtooth';
    snapOsc.frequency.setValueAtTime(980, t);
    snapOsc.frequency.exponentialRampToValueAtTime(140, t + 0.14);
    snapGain.gain.setValueAtTime(0.16, t);
    snapGain.gain.exponentialRampToValueAtTime(0.001, t + 0.16);
    snapOsc.connect(snapGain);
    snapGain.connect(this.masterGain!);
    snapOsc.start(t);
    snapOsc.stop(t + 0.18);

    // Festive Uttarayan triumphant brass-like triad
    const chord = [440, 554.37, 659.25, 880];
    chord.forEach((freq, i) => {
      if (!this.ctx || !this.masterGain) return;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'triangle';
      const start = t + 0.06 + i * 0.04;
      osc.frequency.setValueAtTime(freq, start);
      gain.gain.setValueAtTime(0.001, start);
      gain.gain.linearRampToValueAtTime(0.1, start + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.001, start + 0.55);
      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start(start);
      osc.stop(start + 0.58);
    });
  }

  public playStringSnap(): void {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(760, t);
    osc.frequency.exponentialRampToValueAtTime(85, t + 0.28);
    gain.gain.setValueAtTime(0.22, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.3);
    osc.connect(gain);
    gain.connect(this.masterGain!);
    osc.start(t);
    osc.stop(t + 0.32);
  }

  public dispose(): void {
    try {
      void this.ctx?.close();
    } catch {
      // ignore
    }
    this.ctx = null;
    this.unlocked = false;
  }
}
