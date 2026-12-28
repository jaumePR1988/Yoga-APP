export type AudioPresetId = 'rain' | 'gallecs' | 'shaleta';

class AmbientYogaAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private presetGain: GainNode | null = null;
  private filter: BiquadFilterNode | null = null;
  private convolver: ConvolverNode | null = null;
  private activeNodes: AudioNode[] = [];
  private chimeTimer: number | null = null;
  private currentPreset: AudioPresetId = 'rain';
  private volume = 0.24;
  private playing = false;

  private ensureContext(): AudioContext {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      this.ctx = new AudioCtx();

      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = 0;

      this.filter = this.ctx.createBiquadFilter();
      this.filter.type = 'lowpass';
      this.filter.frequency.value = 950;
      this.filter.Q.value = 0.5;

      // Soft stereo convolution reverb impulse response
      this.convolver = this.ctx.createConvolver();
      this.convolver.buffer = this.createReverbImpulse(this.ctx, 2.4, 2.8);

      const dryGain = this.ctx.createGain();
      dryGain.gain.value = 0.7;
      const wetGain = this.ctx.createGain();
      wetGain.gain.value = 0.3;

      this.filter.connect(dryGain);
      this.filter.connect(this.convolver);
      this.convolver.connect(wetGain);
      dryGain.connect(this.masterGain);
      wetGain.connect(this.masterGain);
      this.masterGain.connect(this.ctx.destination);
    }
    return this.ctx;
  }

  private createReverbImpulse(ctx: AudioContext, durationSec: number, decay: number): AudioBuffer {
    const sampleRate = ctx.sampleRate;
    const length = Math.floor(sampleRate * durationSec);
    const impulse = ctx.createBuffer(2, length, sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const data = impulse.getChannelData(ch);
      for (let i = 0; i < length; i++) {
        data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / length, decay);
      }
    }
    return impulse;
  }

  private createPinkNoiseBuffer(ctx: AudioContext, seconds = 5): AudioBuffer {
    const bufSize = ctx.sampleRate * seconds;
    const noiseBuf = ctx.createBuffer(2, bufSize, ctx.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const out = noiseBuf.getChannelData(ch);
      let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
      for (let i = 0; i < bufSize; i++) {
        const white = Math.random() * 2 - 1;
        b0 = 0.99886 * b0 + white * 0.0555179;
        b1 = 0.99332 * b1 + white * 0.0750759;
        b2 = 0.96900 * b2 + white * 0.1538520;
        b3 = 0.86650 * b3 + white * 0.3104856;
        b4 = 0.55000 * b4 + white * 0.5329522;
        b5 = -0.7616 * b5 - white * 0.0168980;
        out[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.06;
        b6 = white * 0.115926;
      }
    }
    return noiseBuf;
  }

  private teardownPresetNodes(): void {
    if (this.chimeTimer !== null) {
      window.clearInterval(this.chimeTimer);
      this.chimeTimer = null;
    }
    for (const node of this.activeNodes) {
      try {
        if ('stop' in node && typeof (node as OscillatorNode).stop === 'function') {
          (node as OscillatorNode).stop();
        }
        node.disconnect();
      } catch {
        // node may already be stopped
      }
    }
    this.activeNodes = [];
    if (this.presetGain) {
      try {
        this.presetGain.disconnect();
      } catch {
        // ignore
      }
      this.presetGain = null;
    }
  }

  private buildPreset(preset: AudioPresetId): void {
    if (!this.ctx || !this.filter) return;
    this.teardownPresetNodes();

    const ctx = this.ctx;
    const groupGain = ctx.createGain();
    groupGain.gain.setValueAtTime(0.0001, ctx.currentTime);
    groupGain.gain.exponentialRampToValueAtTime(0.9, ctx.currentTime + 1.6);
    groupGain.connect(this.filter);
    this.presetGain = groupGain;

    if (preset === 'rain') {
      // Gentle warm rain / water murmur + sparse soft felt-piano notes (zero beating, zero LFO wobble)
      this.filter.frequency.setTargetAtTime(1100, ctx.currentTime, 0.5);
      const rainNoise = ctx.createBufferSource();
      rainNoise.buffer = this.createPinkNoiseBuffer(ctx, 6);
      rainNoise.loop = true;

      const rainFilter = ctx.createBiquadFilter();
      rainFilter.type = 'lowpass';
      rainFilter.frequency.value = 820;

      const rainGain = ctx.createGain();
      rainGain.gain.value = 0.42;

      rainNoise.connect(rainFilter);
      rainFilter.connect(rainGain);
      rainGain.connect(groupGain);
      rainNoise.start();
      this.activeNodes.push(rainNoise, rainFilter, rainGain);

      // Warm felt-piano notes in Fmaj7 / Cmaj9 (fast soft hammer attack, warm harmonic decay — no flute swell)
      const chords: number[][] = [
        [261.63, 329.63], // C4 + E4
        [293.66, 392.0],  // D4 + G4
        [220.0, 329.63],  // A3 + E4
        [174.61, 261.63], // F3 + C4
        [196.0, 293.66],  // G3 + D4
        [261.63, 392.0],  // C4 + G4
      ];
      let chordIdx = 0;
      const triggerPianoKey = (freq: number, startTime: number, vel: number) => {
        if (!this.ctx || !this.presetGain) return;
        const bodyOsc = this.ctx.createOscillator();
        const overtoneOsc = this.ctx.createOscillator();
        const keyFilter = this.ctx.createBiquadFilter();
        const bodyGain = this.ctx.createGain();
        const overtoneGain = this.ctx.createGain();
        const env = this.ctx.createGain();

        bodyOsc.type = 'triangle';
        bodyOsc.frequency.setValueAtTime(freq, startTime);
        overtoneOsc.type = 'sine';
        overtoneOsc.frequency.setValueAtTime(freq * 2, startTime);

        keyFilter.type = 'lowpass';
        keyFilter.frequency.setValueAtTime(1600, startTime);
        keyFilter.frequency.exponentialRampToValueAtTime(420, startTime + 2.4);

        bodyGain.gain.value = 0.78;
        overtoneGain.gain.value = 0.22;

        // Fast felt hammer attack (16ms) + natural piano string decay
        env.gain.setValueAtTime(0.0001, startTime);
        env.gain.linearRampToValueAtTime(vel, startTime + 0.016);
        env.gain.exponentialRampToValueAtTime(vel * 0.42, startTime + 0.55);
        env.gain.exponentialRampToValueAtTime(0.0001, startTime + 3.8);

        bodyOsc.connect(bodyGain);
        overtoneOsc.connect(overtoneGain);
        bodyGain.connect(keyFilter);
        overtoneGain.connect(keyFilter);
        keyFilter.connect(env);
        env.connect(this.presetGain);

        bodyOsc.start(startTime);
        overtoneOsc.start(startTime);
        bodyOsc.stop(startTime + 4.0);
        overtoneOsc.stop(startTime + 4.0);
      };

      const playSoftPiano = () => {
        if (!this.ctx || !this.presetGain || !this.playing) return;
        const now = this.ctx.currentTime;
        const pair = chords[chordIdx % chords.length];
        chordIdx += 1;
        triggerPianoKey(pair[0], now, 0.075);
        triggerPianoKey(pair[1], now + 0.42, 0.055);
      };
      window.setTimeout(playSoftPiano, 900);
      this.chimeTimer = window.setInterval(playSoftPiano, 5200);
    } else if (preset === 'gallecs') {
      // Soft Mediterranean breeze over grass + very subtle steady chord
      this.filter.frequency.setTargetAtTime(860, ctx.currentTime, 0.6);
      const noise = ctx.createBufferSource();
      noise.buffer = this.createPinkNoiseBuffer(ctx, 6);
      noise.loop = true;

      const breezeFilter = ctx.createBiquadFilter();
      breezeFilter.type = 'bandpass';
      breezeFilter.frequency.value = 420;
      breezeFilter.Q.value = 0.7;

      const breezeGain = ctx.createGain();
      breezeGain.gain.value = 0.38;

      noise.connect(breezeFilter);
      breezeFilter.connect(breezeGain);
      breezeGain.connect(groupGain);
      noise.start();
      this.activeNodes.push(noise, breezeFilter, breezeGain);

      // Steady, clean Cmaj9 soft whisper pad (no detune wobble)
      [130.81, 196.0, 246.94, 293.66].forEach((freq) => {
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.value = freq;
        g.gain.value = 0.028;
        osc.connect(g);
        g.connect(groupGain);
        osc.start();
        this.activeNodes.push(osc, g);
      });
    } else {
      // Calma de Shaleta — pure steady warm pad + soft room air (zero detuning, zero dizzying modulation)
      this.filter.frequency.setTargetAtTime(620, ctx.currentTime, 0.7);
      const air = ctx.createBufferSource();
      air.buffer = this.createPinkNoiseBuffer(ctx, 5);
      air.loop = true;
      const airGain = ctx.createGain();
      airGain.gain.value = 0.16;
      air.connect(airGain);
      airGain.connect(groupGain);
      air.start();
      this.activeNodes.push(air, airGain);

      const chord = [
        { f: 146.83, g: 0.055 }, // D3
        { f: 220.0, g: 0.04 },   // A3
        { f: 293.66, g: 0.025 }, // D4
        { f: 329.63, g: 0.018 }, // E4
      ];
      chord.forEach(({ f, g }) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.value = f;
        gain.gain.value = g;
        osc.connect(gain);
        gain.connect(groupGain);
        osc.start();
        this.activeNodes.push(osc, gain);
      });
    }
  }

  public async play(preset?: AudioPresetId): Promise<void> {
    if (preset) this.currentPreset = preset;
    const ctx = this.ensureContext();
    if (ctx.state === 'suspended') {
      await ctx.resume();
    }
    this.playing = true;
    this.buildPreset(this.currentPreset);
    if (this.masterGain) {
      this.masterGain.gain.cancelScheduledValues(ctx.currentTime);
      this.masterGain.gain.setValueAtTime(Math.max(0.0001, this.masterGain.gain.value), ctx.currentTime);
      this.masterGain.gain.linearRampToValueAtTime(this.volume, ctx.currentTime + 1.8);
    }
  }

  public pause(): void {
    this.playing = false;
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    this.masterGain.gain.cancelScheduledValues(now);
    this.masterGain.gain.setValueAtTime(this.masterGain.gain.value, now);
    this.masterGain.gain.linearRampToValueAtTime(0.0001, now + 0.9);
    window.setTimeout(() => {
      if (!this.playing) this.teardownPresetNodes();
    }, 950);
  }

  public async setPreset(preset: AudioPresetId): Promise<void> {
    this.currentPreset = preset;
    if (this.playing) {
      await this.play(preset);
    }
  }

  public setVolume(vol: number): void {
    this.volume = Math.max(0, Math.min(1, vol));
    if (this.ctx && this.masterGain && this.playing) {
      this.masterGain.gain.setTargetAtTime(this.volume, this.ctx.currentTime, 0.08);
    }
  }

  public getState() {
    return {
      playing: this.playing,
      preset: this.currentPreset,
      volume: this.volume,
    };
  }
}

export const ambientAudio = new AmbientYogaAudioEngine();
