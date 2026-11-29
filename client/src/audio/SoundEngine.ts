import type { EnvironmentId } from '@shared/types';

export class SoundEngine {
  private ctx: AudioContext | null = null;
  private muted = false;
  private currentEnv: EnvironmentId | null = null;
  private ambientGain: GainNode | null = null;
  private ambientTimer: number | null = null;
  private ambientSource: AudioBufferSourceNode | null = null;

  isMuted(): boolean {
    return this.muted;
  }

  toggleMute(): boolean {
    this.muted = !this.muted;
    if (this.ambientGain && this.ctx) {
      this.ambientGain.gain.setTargetAtTime(this.muted ? 0 : 0.08, this.ctx.currentTime, 0.08);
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
    gain.gain.value = this.muted ? 0 : 0.08;
    gain.connect(this.ctx.destination);
    this.ambientGain = gain;

    if (env === 'campfire' || env === 'beach' || env === 'cafe') {
      this.startNoiseBed(env, gain);
    } else if (env === 'club') {
      this.startClubPulse(gain);
    }
  }

  private stopAmbient(): void {
    if (this.ambientTimer !== null) {
      window.clearInterval(this.ambientTimer);
      this.ambientTimer = null;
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

  private startNoiseBed(env: 'campfire' | 'cafe' | 'beach', target: GainNode): void {
    if (!this.ctx) return;
    const bufferSize = this.ctx.sampleRate * 2;
    const buffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);

    let lastOut = 0;
    for (let i = 0; i < bufferSize; i++) {
      const white = Math.random() * 2 - 1;
      lastOut = (lastOut + 0.03 * white) / 1.03;
      data[i] = lastOut * 2.5;
      if (env === 'campfire' && Math.random() < 0.002) {
        data[i] += (Math.random() - 0.5) * 0.65;
      }
    }

    const src = this.ctx.createBufferSource();
    src.buffer = buffer;
    src.loop = true;

    const filter = this.ctx.createBiquadFilter();
    filter.type = env === 'beach' ? 'lowpass' : 'bandpass';
    filter.frequency.value = env === 'campfire' ? 520 : env === 'beach' ? 420 : 340;
    filter.Q.value = env === 'beach' ? 0.7 : 1.1;

    src.connect(filter);
    filter.connect(target);
    src.start();
    this.ambientSource = src;
  }

  private startClubPulse(target: GainNode): void {
    if (!this.ctx) return;
    const beat = () => {
      if (!this.ctx || this.muted || this.currentEnv !== 'club') return;
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const env = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(110, now);
      osc.frequency.exponentialRampToValueAtTime(42, now + 0.14);
      env.gain.setValueAtTime(0.35, now);
      env.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
      osc.connect(env);
      env.connect(target);
      osc.start(now);
      osc.stop(now + 0.18);
    };
    beat();
    this.ambientTimer = window.setInterval(beat, 500);
  }

  playSfx(kind: 'chat' | 'action' | 'match' | 'splash' | 'fire'): void {
    if (this.muted) return;
    this.unlock();
    if (!this.ctx) return;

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
