export type RadioMode = 'OUTRUN SYNTH' | '8-BIT RAD' | 'OFF';

const RADIO_MODES: RadioMode[] = ['OUTRUN SYNTH', '8-BIT RAD', 'OFF'];

/**
 * Real-Sample + Hybrid Web Audio Engine:
 * - Loads real Ferrari F8 Tributo 3.9L Twin-Turbo V8 audio (`public/audio/ferrari-v8.opus`)
 * - Automatically extracts seamless crossfaded Low/Mid-RPM and High-RPM loop buffers
 * - Pitch-shifts (`playbackRate`) and crossfades between loops in real time from RPM & throttle load
 * - Falls back seamlessly to multi-harmonic V8 synthesis while loading
 */
export class SoundEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;

  // Real Ferrari V8 sample loop nodes
  private sampleLoaded = false;
  private sampleLoading = false;
  private lowLoopSrc: AudioBufferSourceNode | null = null;
  private highLoopSrc: AudioBufferSourceNode | null = null;
  private lowLoopGain: GainNode | null = null;
  private highLoopGain: GainNode | null = null;
  private sampleFilter: BiquadFilterNode | null = null;
  private sampleMasterGain: GainNode | null = null;

  // Fallback synth V8 nodes (active until sample finishes decoding)
  private oscSub: OscillatorNode | null = null;
  private oscFund: OscillatorNode | null = null;
  private engineFilter: BiquadFilterNode | null = null;
  private synthGain: GainNode | null = null;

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
    this.masterGain.gain.value = 0.48;
    this.masterGain.connect(this.ctx.destination);

    // 1. Real Ferrari V8 Sample Pipeline
    this.sampleFilter = this.ctx.createBiquadFilter();
    this.sampleFilter.type = 'lowpass';
    this.sampleFilter.frequency.value = 2600;
    this.sampleFilter.Q.value = 0.8;

    this.sampleMasterGain = this.ctx.createGain();
    this.sampleMasterGain.gain.value = 0;

    this.lowLoopGain = this.ctx.createGain();
    this.lowLoopGain.gain.value = 1;
    this.highLoopGain = this.ctx.createGain();
    this.highLoopGain.gain.value = 0;

    this.lowLoopGain.connect(this.sampleFilter);
    this.highLoopGain.connect(this.sampleFilter);
    this.sampleFilter.connect(this.sampleMasterGain);
    this.sampleMasterGain.connect(this.masterGain);

    this.loadRealFerrariSample();

    // 2. Fallback V8 Synth (used only during initial ~200ms fetch/decode)
    this.oscSub = this.ctx.createOscillator();
    this.oscFund = this.ctx.createOscillator();
    this.oscSub.type = 'triangle';
    this.oscFund.type = 'sawtooth';
    this.engineFilter = this.ctx.createBiquadFilter();
    this.engineFilter.type = 'lowpass';
    this.engineFilter.frequency.value = 320;
    this.synthGain = this.ctx.createGain();
    this.synthGain.gain.value = 0;
    this.oscSub.connect(this.engineFilter);
    this.oscFund.connect(this.engineFilter);
    this.engineFilter.connect(this.synthGain);
    this.synthGain.connect(this.masterGain);
    this.oscSub.start();
    this.oscFund.start();

    // 3. Twin-Turbo Spool Whistle
    this.turboOsc = this.ctx.createOscillator();
    this.turboOsc.type = 'sine';
    this.turboOsc.frequency.value = 2600;
    this.turboGain = this.ctx.createGain();
    this.turboGain.gain.value = 0;
    this.turboOsc.connect(this.turboGain);
    this.turboGain.connect(this.masterGain);
    this.turboOsc.start();

    // 4. Tire Screech Noise Generator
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

  private async loadRealFerrariSample() {
    if (!this.ctx || this.sampleLoading || this.sampleLoaded) return;
    this.sampleLoading = true;

    try {
      const base = import.meta.env.BASE_URL || '/';
      const url = `${base}audio/ferrari-v8.opus`;
      const resp = await fetch(url);
      if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
      const arr = await resp.arrayBuffer();
      const decoded = await this.ctx.decodeAudioData(arr);

      // Scan decoded buffer for best sustained Low/Mid-RPM and High-RPM loop windows
      const { lowStart, highStart } = findBestRpmWindows(decoded, 1.35);
      const lowBuffer = extractCrossfadedLoop(this.ctx, decoded, lowStart, 1.35, 0.14);
      const highBuffer = extractCrossfadedLoop(this.ctx, decoded, highStart, 1.35, 0.14);

      this.lowLoopSrc = this.ctx.createBufferSource();
      this.lowLoopSrc.buffer = lowBuffer;
      this.lowLoopSrc.loop = true;
      this.lowLoopSrc.connect(this.lowLoopGain!);
      this.lowLoopSrc.start();

      this.highLoopSrc = this.ctx.createBufferSource();
      this.highLoopSrc.buffer = highBuffer;
      this.highLoopSrc.loop = true;
      this.highLoopSrc.connect(this.highLoopGain!);
      this.highLoopSrc.start();

      this.sampleLoaded = true;
    } catch {
      // Keep fallback synth if sample fails to load
    } finally {
      this.sampleLoading = false;
    }
  }

  public getRadioMode(): RadioMode {
    return RADIO_MODES[this.radioIdx];
  }

  public cycleRadio(): RadioMode {
    this.radioIdx = (this.radioIdx + 1) % RADIO_MODES.length;
    return this.getRadioMode();
  }

  public updateEngine(
    rpm: number,
    throttleLoad: number,
    turboActive: boolean,
    screechAmount: number,
    active: boolean
  ) {
    if (!this.ctx || !this.screechGain || !this.turboOsc || !this.turboGain) {
      return;
    }

    const now = this.ctx.currentTime;
    const rpmNorm = Math.max(0, Math.min(1, (rpm - 1000) / 7500));

    if (!active) {
      if (this.sampleMasterGain) this.sampleMasterGain.gain.setTargetAtTime(0, now, 0.06);
      if (this.synthGain) this.synthGain.gain.setTargetAtTime(0, now, 0.06);
      this.turboGain.gain.setTargetAtTime(0, now, 0.05);
      this.screechGain.gain.setTargetAtTime(0, now, 0.05);
      return;
    }

    if (
      this.sampleLoaded &&
      this.lowLoopSrc &&
      this.highLoopSrc &&
      this.lowLoopGain &&
      this.highLoopGain &&
      this.sampleFilter &&
      this.sampleMasterGain
    ) {
      // Mute fallback synth
      if (this.synthGain) this.synthGain.gain.setTargetAtTime(0, now, 0.04);

      // Pitch-shift real Ferrari V8 loops smoothly across RPM range
      const lowRate = 0.72 + rpmNorm * 0.72;
      const highRate = 0.76 + rpmNorm * 0.68;
      this.lowLoopSrc.playbackRate.setTargetAtTime(lowRate, now, 0.03);
      this.highLoopSrc.playbackRate.setTargetAtTime(highRate, now, 0.03);

      // Equal-power crossfade from Low/Mid V8 rumble to High-RPM V8 scream
      const highMix = Math.min(1, Math.max(0, (rpmNorm - 0.15) / 0.75));
      this.lowLoopGain.gain.setTargetAtTime(Math.cos(highMix * Math.PI * 0.5), now, 0.04);
      this.highLoopGain.gain.setTargetAtTime(Math.sin(highMix * Math.PI * 0.5), now, 0.04);

      // Throttle load opens up the exhaust brightness
      const cutoff = 950 + rpmNorm * 3200 + throttleLoad * 2400 + (turboActive ? 900 : 0);
      this.sampleFilter.frequency.setTargetAtTime(cutoff, now, 0.04);

      const vol = 0.42 + rpmNorm * 0.24 + throttleLoad * 0.22;
      this.sampleMasterGain.gain.setTargetAtTime(vol, now, 0.04);
    } else if (this.oscSub && this.oscFund && this.engineFilter && this.synthGain) {
      // Fallback synth while sample decodes
      const f0 = Math.max(34, (rpm / 60) * 2.0);
      this.oscSub.frequency.setTargetAtTime(f0, now, 0.025);
      this.oscFund.frequency.setTargetAtTime(f0 * 2.0, now, 0.025);
      this.engineFilter.frequency.setTargetAtTime(240 + rpmNorm * 1400, now, 0.04);
      this.synthGain.gain.setTargetAtTime(0.16 + throttleLoad * 0.06, now, 0.04);
    }

    // Subtle Twin-Turbo Spool Whistle
    const turboFreq = 2200 + rpmNorm * 1800 + (turboActive ? 550 : 0);
    this.turboOsc.frequency.setTargetAtTime(turboFreq, now, 0.08);
    this.turboGain.gain.setTargetAtTime(turboActive ? 0.018 : rpmNorm * throttleLoad * 0.006, now, 0.08);

    this.screechGain.gain.setTargetAtTime(Math.min(0.14, screechAmount * 0.14), now, 0.04);
  }

  public playGearShift(upshift: boolean) {
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;

    if (upshift && this.sampleMasterGain) {
      this.sampleMasterGain.gain.setValueAtTime(0.16, now);
      this.sampleMasterGain.gain.setTargetAtTime(0.65, now + 0.055, 0.04);
    }

    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(upshift ? 115 : 175, now);
    osc.frequency.exponentialRampToValueAtTime(upshift ? 48 : 85, now + 0.08);

    gain.gain.setValueAtTime(0.1, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.09);

    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.1);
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
      bassGain.gain.setValueAtTime(0.045, now);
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
        leadGain.gain.setValueAtTime(0.038, now);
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

/**
 * Scans the decoded Ferrari recording to locate a steady low/mid-RPM window
 * and a sustained high-RPM rev window.
 */
function findBestRpmWindows(buffer: AudioBuffer, windowSec: number): { lowStart: number; highStart: number } {
  const sr = buffer.sampleRate;
  const ch = buffer.getChannelData(0);
  const winSamples = Math.floor(windowSec * sr);
  const stepSamples = Math.floor(0.25 * sr);

  let lowStart = 1.0;
  let lowScore = Infinity;
  let highStart = Math.max(0, buffer.duration * 0.5);
  let highScore = -1;

  for (let start = Math.floor(0.5 * sr); start + winSamples < ch.length - Math.floor(0.5 * sr); start += stepSamples) {
    let sumSq = 0;
    for (let i = 0; i < winSamples; i += 4) {
      const v = ch[start + i];
      sumSq += v * v;
    }
    const rms = Math.sqrt(sumSq / (winSamples / 4));
    const tSec = start / sr;

    // Pick an audible but moderate steady idle/cruise section for low loop
    if (rms > 0.035 && rms < lowScore) {
      lowScore = rms;
      lowStart = tSec;
    }
    // Pick the loudest sustained rev section for high loop
    if (rms > highScore) {
      highScore = rms;
      highStart = tSec;
    }
  }

  return { lowStart, highStart };
}

/**
 * Extracts a seamless, click-free looping AudioBuffer by crossfading the tail
 * into the head using a raised-cosine fade.
 */
function extractCrossfadedLoop(
  ctx: AudioContext,
  src: AudioBuffer,
  startSec: number,
  durSec: number,
  fadeSec: number
): AudioBuffer {
  const sr = src.sampleRate;
  const totalSamples = Math.floor(durSec * sr);
  const fadeSamples = Math.floor(fadeSec * sr);
  const startSample = Math.min(Math.floor(startSec * sr), Math.max(0, src.length - totalSamples - fadeSamples));

  const out = ctx.createBuffer(src.numberOfChannels, totalSamples, sr);
  for (let c = 0; c < src.numberOfChannels; c++) {
    const inData = src.getChannelData(c);
    const outData = out.getChannelData(c);
    for (let i = 0; i < totalSamples; i++) {
      outData[i] = inData[startSample + i] || 0;
    }
    // Crossfade end overlap into start for zero-click seamless looping
    for (let i = 0; i < fadeSamples; i++) {
      const alpha = 0.5 * (1 - Math.cos((Math.PI * i) / fadeSamples));
      const tailSample = inData[startSample + totalSamples + i] || 0;
      outData[i] = outData[i] * alpha + tailSample * (1 - alpha);
    }
  }
  return out;
}
