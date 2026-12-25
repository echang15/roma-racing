export type RadioMode = 'OUTRUN SYNTH' | '8-BIT RAD' | 'OFF';

const RADIO_MODES: RadioMode[] = ['OUTRUN SYNTH', '8-BIT RAD', 'OFF'];

/**
 * Procedural Web Audio API sound engine:
 * - Ferrari V8 twin-turbo synth + turbo whistle
 * - Tire screech, collision crunch, checkpoint fanfare, countdown beeps
 * - Toggleable synthwave / 8-bit chiptune background music
 */
export class SoundEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;

  // Engine nodes
  private osc1: OscillatorNode | null = null;
  private osc2: OscillatorNode | null = null;
  private engineFilter: BiquadFilterNode | null = null;
  private engineGain: GainNode | null = null;

  // Screech nodes
  private screechGain: GainNode | null = null;

  // Radio BGM
  private radioIdx = 0;
  private bgmTimer: number | null = null;
  private step = 0;

  public init() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') {
        this.ctx.resume();
      }
      return;
    }

    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    this.ctx = new AudioCtx();

    this.masterGain = this.ctx.createGain();
    this.masterGain.gain.value = 0.42;
    this.masterGain.connect(this.ctx.destination);

    // Engine synth
    this.osc1 = this.ctx.createOscillator();
    this.osc2 = this.ctx.createOscillator();
    this.osc1.type = 'sawtooth';
    this.osc2.type = 'triangle';

    this.engineFilter = this.ctx.createBiquadFilter();
    this.engineFilter.type = 'lowpass';
    this.engineFilter.frequency.value = 320;

    this.engineGain = this.ctx.createGain();
    this.engineGain.gain.value = 0.0;

    this.osc1.connect(this.engineFilter);
    this.osc2.connect(this.engineFilter);
    this.engineFilter.connect(this.engineGain);
    this.engineGain.connect(this.masterGain);

    this.osc1.start();
    this.osc2.start();

    // Tire screech noise generator
    const bufferSize = this.ctx.sampleRate * 1.5;
    const noiseBuffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
    const data = noiseBuffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = Math.random() * 2 - 1;
    }

    const noiseSrc = this.ctx.createBufferSource();
    noiseSrc.buffer = noiseBuffer;
    noiseSrc.loop = true;

    const bandpass = this.ctx.createBiquadFilter();
    bandpass.type = 'bandpass';
    bandpass.frequency.value = 1400;
    bandpass.Q.value = 4.5;

    this.screechGain = this.ctx.createGain();
    this.screechGain.gain.value = 0;

    noiseSrc.connect(bandpass);
    bandpass.connect(this.screechGain);
    this.screechGain.connect(this.masterGain);
    noiseSrc.start();

    this.startBgmLoop();
  }

  public getRadioMode(): RadioMode {
    return RADIO_MODES[this.radioIdx];
  }

  public cycleRadio(): RadioMode {
    this.radioIdx = (this.radioIdx + 1) % RADIO_MODES.length;
    return this.getRadioMode();
  }

  public updateEngine(speedKmh: number, turboActive: boolean, screechAmount: number, active: boolean) {
    if (!this.ctx || !this.osc1 || !this.osc2 || !this.engineFilter || !this.engineGain || !this.screechGain) {
      return;
    }

    const now = this.ctx.currentTime;
    if (!active) {
      this.engineGain.gain.setTargetAtTime(0, now, 0.08);
      this.screechGain.gain.setTargetAtTime(0, now, 0.05);
      return;
    }

    // Simulate 5-speed gear ratios for authentic Ferrari V8 upshift sound
    const gearRatio = (speedKmh % 52) / 52;
    const baseFreq = 58 + speedKmh * 0.65 + gearRatio * 42 + (turboActive ? 28 : 0);

    this.osc1.frequency.setTargetAtTime(baseFreq, now, 0.04);
    this.osc2.frequency.setTargetAtTime(baseFreq * 1.505, now, 0.04);
    this.engineFilter.frequency.setTargetAtTime(280 + speedKmh * 4.5 + (turboActive ? 500 : 0), now, 0.05);
    this.engineGain.gain.setTargetAtTime(0.14 + Math.min(0.12, speedKmh / 1400), now, 0.06);

    this.screechGain.gain.setTargetAtTime(Math.min(0.14, screechAmount * 0.14), now, 0.04);
  }

  public playBeep(high = false) {
    if (!this.ctx || !this.masterGain) return;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'square';
    osc.frequency.value = high ? 880 : 440;
    gain.gain.setValueAtTime(0.18, this.ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, this.ctx.currentTime + (high ? 0.35 : 0.16));
    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start();
    osc.stop(this.ctx.currentTime + 0.38);
  }

  public playCrash() {
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(160, now);
    osc.frequency.exponentialRampToValueAtTime(36, now + 0.32);
    gain.gain.setValueAtTime(0.35, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.35);
    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.36);
  }

  public playCheckpoint() {
    if (!this.ctx || !this.masterGain) return;
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((freq, idx) => {
      if (!this.ctx || !this.masterGain) return;
      const t = this.ctx.currentTime + idx * 0.075;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.value = freq;
      gain.gain.setValueAtTime(0.22, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.25);
      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start(t);
      osc.stop(t + 0.26);
    });
  }

  private startBgmLoop() {
    if (this.bgmTimer !== null) return;
    const bassLine = [110, 110, 130.81, 146.83, 98, 98, 123.47, 130.81];
    const leadLine = [440, 523.25, 659.25, 587.33, 523.25, 440, 392, 523.25];

    this.bgmTimer = window.setInterval(() => {
      const mode = this.getRadioMode();
      if (mode === 'OFF' || !this.ctx || !this.masterGain || this.ctx.state !== 'running') {
        return;
      }

      const now = this.ctx.currentTime;
      const idx = this.step % 8;

      // Bass pulse
      const bassOsc = this.ctx.createOscillator();
      const bassGain = this.ctx.createGain();
      bassOsc.type = mode === '8-BIT RAD' ? 'square' : 'sawtooth';
      bassOsc.frequency.value = bassLine[idx];
      bassGain.gain.setValueAtTime(0.07, now);
      bassGain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
      bassOsc.connect(bassGain);
      bassGain.connect(this.masterGain);
      bassOsc.start(now);
      bassOsc.stop(now + 0.17);

      // Lead arpeggio every 2nd step
      if (this.step % 2 === 0) {
        const leadOsc = this.ctx.createOscillator();
        const leadGain = this.ctx.createGain();
        leadOsc.type = mode === '8-BIT RAD' ? 'square' : 'triangle';
        leadOsc.frequency.value = leadLine[(this.step / 2) % leadLine.length];
        leadGain.gain.setValueAtTime(0.06, now);
        leadGain.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
        leadOsc.connect(leadGain);
        leadGain.connect(this.masterGain);
        leadOsc.start(now);
        leadOsc.stop(now + 0.25);
      }

      this.step++;
    }, 175);
  }

  public dispose() {
    if (this.bgmTimer !== null) {
      clearInterval(this.bgmTimer);
      this.bgmTimer = null;
    }
    if (this.ctx) {
      this.ctx.close();
      this.ctx = null;
    }
  }
}
