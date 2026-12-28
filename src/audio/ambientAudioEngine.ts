export type AudioPresetId = 'bowls' | 'gallecs' | 'shaleta';

class AmbientYogaAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private presetGain: GainNode | null = null;
  private filter: BiquadFilterNode | null = null;
  private convolver: ConvolverNode | null = null;
  private activeNodes: AudioNode[] = [];
  private chimeTimer: number | null = null;
  private currentPreset: AudioPresetId = 'bowls';
  private volume = 0.28;
  private playing = false;

  private ensureContext(): AudioContext {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      this.ctx = new AudioCtx();

      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = 0;

      this.filter = this.ctx.createBiquadFilter();
      this.filter.type = 'lowpass';
      this.filter.frequency.value = 1100;
      this.filter.Q.value = 0.7;

      // Soft stereo convolution reverb impulse response
      this.convolver = this.ctx.createConvolver();
      this.convolver.buffer = this.createReverbImpulse(this.ctx, 3.2, 2.4);

      const dryGain = this.ctx.createGain();
      dryGain.gain.value = 0.58;
      const wetGain = this.ctx.createGain();
      wetGain.gain.value = 0.42;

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
    groupGain.gain.exponentialRampToValueAtTime(0.95, ctx.currentTime + 1.4);
    groupGain.connect(this.filter);
    this.presetGain = groupGain;

    if (preset === 'bowls') {
      this.filter.frequency.setTargetAtTime(1150, ctx.currentTime, 0.6);
      // Warm F-major pentatonic Tibetan singing bowl harmonics
      const freqs = [174.61, 175.41, 261.63, 349.23, 523.25];
      const amps = [0.22, 0.14, 0.11, 0.06, 0.03];
      freqs.forEach((f, idx) => {
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.value = f;
        g.gain.value = amps[idx];
        osc.connect(g);
        g.connect(groupGain);
        osc.start();
        this.activeNodes.push(osc, g);
      });

      // Gentle breathing shimmer LFO
      const lfo = ctx.createOscillator();
      const lfoGain = ctx.createGain();
      lfo.type = 'sine';
      lfo.frequency.value = 0.085;
      lfoGain.gain.value = 180;
      lfo.connect(lfoGain);
      lfoGain.connect(this.filter.frequency);
      lfo.start();
      this.activeNodes.push(lfo, lfoGain);

      // Soft periodic singing-bowl chimes
      const chimeNotes = [349.23, 392.0, 440.0, 523.25, 587.33];
      const playChime = () => {
        if (!this.ctx || !this.presetGain || !this.playing) return;
        const now = this.ctx.currentTime;
        const freq = chimeNotes[Math.floor(Math.random() * chimeNotes.length)];
        const osc = this.ctx.createOscillator();
        const osc2 = this.ctx.createOscillator();
        const env = this.ctx.createGain();
        osc.type = 'sine';
        osc2.type = 'sine';
        osc.frequency.value = freq;
        osc2.frequency.value = freq * 2.004;
        env.gain.setValueAtTime(0.0001, now);
        env.gain.linearRampToValueAtTime(0.09, now + 0.18);
        env.gain.exponentialRampToValueAtTime(0.0001, now + 6.5);
        osc.connect(env);
        osc2.connect(env);
        env.connect(this.presetGain);
        osc.start(now);
        osc2.start(now);
        osc.stop(now + 6.7);
        osc2.stop(now + 6.7);
      };
      window.setTimeout(playChime, 800);
      this.chimeTimer = window.setInterval(playChime, 8500);
    } else if (preset === 'gallecs') {
      this.filter.frequency.setTargetAtTime(920, ctx.currentTime, 0.6);
      // Warm sculpted brown/pink Mediterranean breeze
      const bufSize = ctx.sampleRate * 4;
      const noiseBuf = ctx.createBuffer(1, bufSize, ctx.sampleRate);
      const out = noiseBuf.getChannelData(0);
      let lastOut = 0;
      for (let i = 0; i < bufSize; i++) {
        const white = Math.random() * 2 - 1;
        out[i] = (lastOut + 0.02 * white) / 1.02;
        lastOut = out[i];
        out[i] *= 3.2;
      }
      const noise = ctx.createBufferSource();
      noise.buffer = noiseBuf;
      noise.loop = true;

      const breezeFilter = ctx.createBiquadFilter();
      breezeFilter.type = 'bandpass';
      breezeFilter.frequency.value = 380;
      breezeFilter.Q.value = 0.9;

      const breezeGain = ctx.createGain();
      breezeGain.gain.value = 0.24;

      const breezeLfo = ctx.createOscillator();
      const breezeLfoGain = ctx.createGain();
      breezeLfo.frequency.value = 0.09;
      breezeLfoGain.gain.value = 180;
      breezeLfo.connect(breezeLfoGain);
      breezeLfoGain.connect(breezeFilter.frequency);

      noise.connect(breezeFilter);
      breezeFilter.connect(breezeGain);
      breezeGain.connect(groupGain);
      noise.start();
      breezeLfo.start();
      this.activeNodes.push(noise, breezeFilter, breezeGain, breezeLfo, breezeLfoGain);

      // Soft Cmaj9 ambient pad
      [130.81, 196.0, 246.94, 293.66].forEach((freq) => {
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.value = freq;
        g.gain.value = 0.045;
        osc.connect(g);
        g.connect(groupGain);
        osc.start();
        this.activeNodes.push(osc, g);
      });
    } else {
      // Silencio de Shaleta — deep C3 + G3 + D4 tanpura fifth drone with 12s breathing filter
      this.filter.frequency.setTargetAtTime(680, ctx.currentTime, 0.7);
      const drones = [
        { f: 130.81, t: 'sine' as OscillatorType, g: 0.24 },
        { f: 131.15, t: 'sine' as OscillatorType, g: 0.14 },
        { f: 196.0, t: 'triangle' as OscillatorType, g: 0.07 },
        { f: 293.66, t: 'sine' as OscillatorType, g: 0.045 },
      ];
      drones.forEach(({ f, t, g }) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = t;
        osc.frequency.value = f;
        gain.gain.value = g;
        osc.connect(gain);
        gain.connect(groupGain);
        osc.start();
        this.activeNodes.push(osc, gain);
      });
      const breathe = ctx.createOscillator();
      const bGain = ctx.createGain();
      breathe.type = 'sine';
      breathe.frequency.value = 1 / 12; // 6s inhale / 6s exhale
      bGain.gain.value = 220;
      breathe.connect(bGain);
      bGain.connect(this.filter.frequency);
      breathe.start();
      this.activeNodes.push(breathe, bGain);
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
