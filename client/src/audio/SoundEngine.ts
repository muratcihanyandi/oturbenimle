import type { EnvironmentId } from '@shared/types';

export class SoundEngine {
  private ctx: AudioContext | null = null;
  private muted = false;
  private currentEnv: EnvironmentId | null = null;
  private ambientGain: GainNode | null = null;
  private ambientTimer: number | null = null;
  private ambientExtraTimer: number | null = null;
  private ambientSource: AudioBufferSourceNode | null = null;
  private lfoOsc: OscillatorNode | null = null;

  isMuted(): boolean {
    return this.muted;
  }

  toggleMute(): boolean {
    this.muted = !this.muted;
    if (this.ambientGain && this.ctx) {
      const targetGain = this.currentEnv === 'beach' ? 0.14 : 0.08;
      this.ambientGain.gain.setTargetAtTime(this.muted ? 0 : targetGain, this.ctx.currentTime, 0.08);
    }
    return this.muted;
  }

  unlock(): void {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
  }

  setEnvironment(env: EnvironmentId | null): void {
    if (this.currentEnv === env) return;
    this.currentEnv = env;
    this.stopAmbient();
    if (!env) return;

    this.unlock();
    if (!this.ctx) return;

    const gain = this.ctx.createGain();
    const level = env === 'beach' ? 0.14 : 0.08;
    gain.gain.value = this.muted ? 0 : level;
    gain.connect(this.ctx.destination);
    this.ambientGain = gain;

    if (env === 'campfire' || env === 'cafe') {
      this.startNoiseBed(env, gain);
    } else if (env === 'beach') {
      this.startOceanWaves(gain);
      this.ambientExtraTimer = window.setInterval(() => {
        if (!this.muted && this.currentEnv === 'beach' && Math.random() < 0.55) {
          this.playSeagullCry();
        }
      }, 6500);
    } else if (env === 'club') {
      this.startClubPulse(gain);
    }
  }

  private stopAmbient(): void {
    if (this.ambientTimer !== null) {
      window.clearInterval(this.ambientTimer);
      this.ambientTimer = null;
    }
    if (this.ambientExtraTimer !== null) {
      window.clearInterval(this.ambientExtraTimer);
      this.ambientExtraTimer = null;
    }
    if (this.lfoOsc) {
      try {
        this.lfoOsc.stop();
        this.lfoOsc.disconnect();
      } catch {
        // ignore
      }
      this.lfoOsc = null;
    }
    if (this.ambientSource) {
      try {
        this.ambientSource.stop();
        this.ambientSource.disconnect();
      } catch {
        // ignore
      }
      this.ambientSource = null;
    }
    if (this.ambientGain) {
      try {
        this.ambientGain.disconnect();
      } catch {
        // ignore
      }
      this.ambientGain = null;
    }
  }

  private startNoiseBed(env: 'campfire' | 'cafe', target: GainNode): void {
    if (!this.ctx) return;
    const bufferSize = this.ctx.sampleRate * 2;
    const buffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);

    let lastOut = 0;
    for (let i = 0; i < bufferSize; i++) {
      const white = Math.random() * 2 - 1;
      lastOut = (lastOut + 0.03 * white) / 1.03;
      data[i] = lastOut * 2.5;
      if (env === 'campfire' && Math.random() < 0.0022) {
        data[i] += (Math.random() - 0.5) * 0.7;
      }
    }

    const src = this.ctx.createBufferSource();
    src.buffer = buffer;
    src.loop = true;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = env === 'campfire' ? 520 : 340;
    filter.Q.value = 1.1;

    src.connect(filter);
    filter.connect(target);
    src.start();
    this.ambientSource = src;
  }

  private startOceanWaves(target: GainNode): void {
    if (!this.ctx) return;
    const bufferSize = this.ctx.sampleRate * 4;
    const buffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);

    let lastOut = 0;
    for (let i = 0; i < bufferSize; i++) {
      const white = Math.random() * 2 - 1;
      lastOut = (lastOut + 0.025 * white) / 1.025;
      data[i] = lastOut * 3.0;
    }

    const src = this.ctx.createBufferSource();
    src.buffer = buffer;
    src.loop = true;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 480;
    filter.Q.value = 0.6;

    // Periodic ocean wave swell LFO
    const waveGain = this.ctx.createGain();
    waveGain.gain.value = 0.55;

    const lfo = this.ctx.createOscillator();
    lfo.type = 'sine';
    lfo.frequency.value = 0.19; // ~5.2s wave period

    const lfoGain = this.ctx.createGain();
    lfoGain.gain.value = 0.38;
    lfo.connect(lfoGain);
    lfoGain.connect(waveGain.gain);

    const lfoFreqGain = this.ctx.createGain();
    lfoFreqGain.gain.value = 280;
    lfo.connect(lfoFreqGain);
    lfoFreqGain.connect(filter.frequency);

    src.connect(filter);
    filter.connect(waveGain);
    waveGain.connect(target);

    src.start();
    lfo.start();
    this.ambientSource = src;
    this.lfoOsc = lfo;
  }

  private startClubPulse(target: GainNode): void {
    if (!this.ctx) return;
    let step = 0;
    const beat = () => {
      if (!this.ctx || this.muted || this.currentEnv !== 'club') return;
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const env = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(118, now);
      osc.frequency.exponentialRampToValueAtTime(44, now + 0.13);
      env.gain.setValueAtTime(0.28, now);
      env.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
      osc.connect(env);
      env.connect(target);
      osc.start(now);
      osc.stop(now + 0.18);

      // Off-beat subtle synth chord / bass
      if (step % 2 === 1) {
        const chordNotes = [220, 261.63, 329.63, 293.66];
        const note = chordNotes[Math.floor(step / 2) % chordNotes.length];
        const synth = this.ctx.createOscillator();
        const sg = this.ctx.createGain();
        synth.type = 'triangle';
        synth.frequency.setValueAtTime(note, now);
        sg.gain.setValueAtTime(0.08, now);
        sg.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
        synth.connect(sg);
        sg.connect(target);
        synth.start(now);
        synth.stop(now + 0.19);
      }
      step++;
    };
    beat();
    this.ambientTimer = window.setInterval(beat, 460);
  }

  playSeagullCry(): void {
    if (this.muted) return;
    this.unlock();
    if (!this.ctx) return;

    const base = this.ctx.currentTime;
    for (let i = 0; i < 2; i++) {
      const t = base + i * 0.24;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(1350 + i * 120, t);
      osc.frequency.linearRampToValueAtTime(1750, t + 0.06);
      osc.frequency.exponentialRampToValueAtTime(980, t + 0.19);

      gain.gain.setValueAtTime(0.001, t);
      gain.gain.linearRampToValueAtTime(0.055, t + 0.04);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.2);

      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(t);
      osc.stop(t + 0.21);
    }
  }

  playSfx(kind: 'chat' | 'action' | 'match' | 'splash' | 'fire' | 'seagull'): void {
    if (this.muted) return;
    this.unlock();
    if (!this.ctx) return;

    if (kind === 'seagull') {
      this.playSeagullCry();
      this.playSfx('splash');
      return;
    }

    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.connect(gain);
    gain.connect(this.ctx.destination);

    if (kind === 'chat') {
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(520, now);
      osc.frequency.exponentialRampToValueAtTime(760, now + 0.07);
      gain.gain.setValueAtTime(0.06, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.09);
      osc.start(now);
      osc.stop(now + 0.1);
    } else if (kind === 'match') {
      osc.type = 'sine';
      osc.frequency.setValueAtTime(440, now);
      osc.frequency.setValueAtTime(660, now + 0.08);
      gain.gain.setValueAtTime(0.08, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
      osc.start(now);
      osc.stop(now + 0.25);
    } else if (kind === 'fire') {
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(150, now);
      osc.frequency.exponentialRampToValueAtTime(85, now + 0.22);
      gain.gain.setValueAtTime(0.06, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
      osc.start(now);
      osc.stop(now + 0.25);
    } else if (kind === 'splash') {
      osc.type = 'sine';
      osc.frequency.setValueAtTime(620, now);
      osc.frequency.exponentialRampToValueAtTime(240, now + 0.18);
      gain.gain.setValueAtTime(0.07, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.2);
      osc.start(now);
      osc.stop(now + 0.21);
    } else {
      osc.type = 'square';
      osc.frequency.setValueAtTime(360, now);
      osc.frequency.exponentialRampToValueAtTime(500, now + 0.09);
      gain.gain.setValueAtTime(0.04, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.11);
      osc.start(now);
      osc.stop(now + 0.12);
    }
  }
}
