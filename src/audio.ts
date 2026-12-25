export type RadioMode = 'OUTRUN SYNTH' | '8-BIT RAD' | 'OFF';

const RADIO_MODES: RadioMode[] = ['OUTRUN SYNTH', '8-BIT RAD', 'OFF'];

/**
 * Procedural Web Audio API sound engine:
 * - Multi-harmonic Ferrari Twin-Turbo V8 synthesis driven by real RPM, throttle load & gear shifts
 * - WaveShaper exhaust saturation + resonant intake/exhaust filtering + turbo spool whistle
 * - DCT upshift pop / downshift rev-match blip, tire screech, crash & checkpoint SFX
 * - Toggleable synthwave / 8-bit chiptune background radio
 */
export class SoundEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;

  // V8 Engine nodes
  private oscSub: OscillatorNode | null = null;
  private oscFund: OscillatorNode | null = null;
  private oscHarm1: OscillatorNode | null = null;
  private oscHarm2: OscillatorNode | null = null;
  private engineFilter: BiquadFilterNode | null = null;
  private exhaustFormant: BiquadFilterNode | null = null;
  private engineGain: GainNode | null = null;

  // Turbo spool whistle
  private turboOsc: OscillatorNode | null = null;
  private turboGain: GainNode | null = null;

  // Tire screech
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

    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    this.ctx = new AudioCtx();

    this.masterGain = this.ctx.createGain();
    this.masterGain.gain.value = 0.44;
    this.masterGain.connect(this.ctx.destination);

    // 1. Ferrari V8 Multi-Oscillator Stack + Soft-Clip WaveShaper Saturation
    this.oscSub = this.ctx.createOscillator();
    this.oscFund = this.ctx.createOscillator();
    this.oscHarm1 = this.ctx.createOscillator();
    this.oscHarm2 = this.ctx.createOscillator();

    this.oscSub.type = 'triangle';
    this.oscFund.type = 'sawtooth';
    this.oscHarm1.type = 'sawtooth';
    this.oscHarm2.type = 'triangle';

    const gSub = this.ctx.createGain();
    const gFund = this.ctx.createGain();
    const gHarm1 = this.ctx.createGain();
    const gHarm2 = this.ctx.createGain();
    gSub.gain.value = 0.48;
    gFund.gain.value = 0.35;
    gHarm1.gain.value = 0.22;
    gHarm2.gain.value = 0.14;

    const shaper = this.ctx.createWaveShaper();
    shaper.curve = makeExhaustSaturationCurve(22);
    shaper.oversample = '2x';

    this.exhaustFormant = this.ctx.createBiquadFilter();
    this.exhaustFormant.type = 'peaking';
    this.exhaustFormant.frequency.value = 240;
    this.exhaustFormant.Q.value = 1.6;
    this.exhaustFormant.gain.value = 5.5;

    this.engineFilter = this.ctx.createBiquadFilter();
    this.engineFilter.type = 'lowpass';
    this.engineFilter.frequency.value = 280;
    this.engineFilter.Q.value = 2.2;

    this.engineGain = this.ctx.createGain();
    this.engineGain.gain.value = 0;

    this.oscSub.connect(gSub);
    this.oscFund.connect(gFund);
    this.oscHarm1.connect(gHarm1);
    this.oscHarm2.connect(gHarm2);

    gSub.connect(shaper);
    gFund.connect(shaper);
    gHarm1.connect(shaper);
    gHarm2.connect(shaper);

    shaper.connect(this.exhaustFormant);
    this.exhaustFormant.connect(this.engineFilter);
    this.engineFilter.connect(this.engineGain);
    this.engineGain.connect(this.masterGain);

    this.oscSub.start();
    this.oscFund.start();
    this.oscHarm1.start();
    this.oscHarm2.start();

    // 2. Twin-Turbo Spool Whistle
    this.turboOsc = this.ctx.createOscillator();
    this.turboOsc.type = 'sine';
    this.turboOsc.frequency.value = 2400;
    this.turboGain = this.ctx.createGain();
    this.turboGain.gain.value = 0;
    this.turboOsc.connect(this.turboGain);
    this.turboGain.connect(this.masterGain);
    this.turboOsc.start();

    // 3. Tire Screech Noise Generator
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
    bandpass.frequency.value = 1450;
    bandpass.Q.value = 5.0;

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

  /**
   * Updates the V8 engine synthesis from real RPM (1000..8500), throttle load (0..1),
   * turbo state, and tire screech.
   */
  public updateEngine(
    rpm: number,
    throttleLoad: number,
    turboActive: boolean,
    screechAmount: number,
    active: boolean
  ) {
    if (
      !this.ctx ||
      !this.oscSub ||
      !this.oscFund ||
      !this.oscHarm1 ||
      !this.oscHarm2 ||
      !this.engineFilter ||
      !this.exhaustFormant ||
      !this.engineGain ||
      !this.turboOsc ||
      !this.turboGain ||
      !this.screechGain
    ) {
      return;
    }

    const now = this.ctx.currentTime;
    if (!active) {
      this.engineGain.gain.setTargetAtTime(0, now, 0.06);
      this.turboGain.gain.setTargetAtTime(0, now, 0.05);
      this.screechGain.gain.setTargetAtTime(0, now, 0.05);
      return;
    }

    // V8 firing frequency: 4 firings per rev -> 1000 RPM ≈ 66.7 Hz, 8500 RPM ≈ 566 Hz
    const f0 = Math.max(32, (rpm / 60) * 2.0); // Half-order rumble base
    this.oscSub.frequency.setTargetAtTime(f0, now, 0.025);
    this.oscFund.frequency.setTargetAtTime(f0 * 2.0, now, 0.025);
    this.oscHarm1.frequency.setTargetAtTime(f0 * 3.01, now, 0.025);
    this.oscHarm2.frequency.setTargetAtTime(f0 * 4.02, now, 0.025);

    const rpmNorm = Math.max(0, Math.min(1, (rpm - 1000) / 7500));
    const filterCutoff = 220 + rpmNorm * 1350 + throttleLoad * 650 + (turboActive ? 450 : 0);
    this.engineFilter.frequency.setTargetAtTime(filterCutoff, now, 0.04);
    this.exhaustFormant.frequency.setTargetAtTime(160 + rpmNorm * 320, now, 0.05);

    const vol = 0.14 + rpmNorm * 0.11 + throttleLoad * 0.08;
    this.engineGain.gain.setTargetAtTime(vol, now, 0.04);

    // Turbo spool whistle
    const turboFreq = 2100 + rpmNorm * 1800 + (turboActive ? 600 : 0);
    this.turboOsc.frequency.setTargetAtTime(turboFreq, now, 0.08);
    this.turboGain.gain.setTargetAtTime(turboActive ? 0.022 : rpmNorm * throttleLoad * 0.008, now, 0.08);

    this.screechGain.gain.setTargetAtTime(Math.min(0.14, screechAmount * 0.14), now, 0.04);
  }

  /**
   * Plays a crisp DCT gear-shift exhaust pop (upshift) or rev-match bark (downshift).
   */
  public playGearShift(upshift: boolean) {
    if (!this.ctx || !this.masterGain || !this.engineGain) return;
    const now = this.ctx.currentTime;

    // Brief ignition-cut dip on upshift
    if (upshift) {
      this.engineGain.gain.setValueAtTime(0.05, now);
      this.engineGain.gain.setTargetAtTime(0.24, now + 0.05, 0.04);
    }

    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(upshift ? 130 : 190, now);
    osc.frequency.exponentialRampToValueAtTime(upshift ? 52 : 95, now + 0.09);

    gain.gain.setValueAtTime(0.16, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.1);

    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.11);
  }

  public playBeep(high = false) {
    if (!this.ctx || !this.masterGain) return;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'triangle';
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

      const bassOsc = this.ctx.createOscillator();
      const bassGain = this.ctx.createGain();
      bassOsc.type = mode === '8-BIT RAD' ? 'square' : 'sawtooth';
      bassOsc.frequency.value = bassLine[idx];
      bassGain.gain.setValueAtTime(0.055, now);
      bassGain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
      bassOsc.connect(bassGain);
      bassGain.connect(this.masterGain);
      bassOsc.start(now);
      bassOsc.stop(now + 0.17);

      if (this.step % 2 === 0) {
        const leadOsc = this.ctx.createOscillator();
        const leadGain = this.ctx.createGain();
        leadOsc.type = mode === '8-BIT RAD' ? 'square' : 'triangle';
        leadOsc.frequency.value = leadLine[(this.step / 2) % leadLine.length];
        leadGain.gain.setValueAtTime(0.045, now);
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

function makeExhaustSaturationCurve(amount: number): Float32Array<ArrayBuffer> {
  const n = 256;
  const curve = new Float32Array(new ArrayBuffer(n * 4));
  for (let i = 0; i < n; i++) {
    const x = (i * 2) / n - 1;
    curve[i] = ((3 + amount) * x * 20 * (Math.PI / 180)) / (Math.PI + amount * Math.abs(x));
  }
  return curve;
}
