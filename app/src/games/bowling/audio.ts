/*
 * Tiny WebAudio synth for bowling, ported from the legacy blip/noise helpers.
 * No assets: short oscillator blips and filtered noise bursts. Audio is
 * decorative - every call is a no-op when the browser blocks it.
 */

import { createAudioContext } from "../../core/audio/unlock";

export class BowlingAudio {
  private context: AudioContext | null = null;
  private master: GainNode | null = null;
  private noise: AudioBuffer | null = null;
  private rollSource: AudioBufferSourceNode | null = null;
  private rollGain: GainNode | null = null;
  private rollFilter: BiquadFilterNode | null = null;
  private muted: boolean;
  private disposed = false;

  constructor(muted = false) {
    this.muted = muted;
  }

  ensure(): void {
    if (this.context || this.disposed) return;
    try {
      const context = createAudioContext();
      if (!context) return;
      this.context = context;
      const master = context.createGain();
      master.gain.value = this.muted ? 0 : 0.5;
      master.connect(context.destination);
      this.master = master;
      const buffer = context.createBuffer(1, context.sampleRate, context.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < data.length; i += 1) data[i] = Math.random() * 2 - 1;
      this.noise = buffer;
    } catch {
      this.context = null;
      this.master = null;
      this.noise = null;
    }
  }

  resume(): void {
    const context = this.context;
    if (context && context.state === "suspended") context.resume().catch(() => {});
  }

  setMuted(muted: boolean): void {
    this.muted = muted;
    if (this.master && this.context) {
      this.master.gain.setTargetAtTime(muted ? 0 : 0.5, this.context.currentTime, 0.03);
    }
  }

  hit(intensity: number): void {
    this.noiseBurst(0.07, 1700, 0.22 * intensity, 1.2);
    this.blip(170, 0.12, "sine", 0.3 * intensity, 0, 60);
  }

  crash(count: number): void {
    this.noiseBurst(0.16, 950, Math.min(0.5, 0.16 + count * 0.05), 0.8);
    this.noiseBurst(0.08, 2400, 0.12, 2, 0.05);
  }

  strike(): void {
    this.blip(523, 0.16, "triangle", 0.2);
    this.blip(659, 0.16, "triangle", 0.2, 0.08);
    this.blip(784, 0.22, "triangle", 0.22, 0.16);
    this.noiseBurst(0.25, 3200, 0.06, 1, 0.16);
  }

  spare(): void {
    this.blip(440, 0.14, "triangle", 0.18);
    this.blip(660, 0.2, "triangle", 0.2, 0.09);
  }

  gutter(): void {
    this.blip(150, 0.3, "sine", 0.2, 0, 65);
  }

  click(): void {
    this.blip(900, 0.04, "square", 0.05);
  }

  rollStart(): void {
    const context = this.context;
    const master = this.master;
    const noise = this.noise;
    if (!context || !master || !noise || this.muted || this.rollSource) return;
    try {
      const source = context.createBufferSource();
      source.buffer = noise;
      source.loop = true;
      const filter = context.createBiquadFilter();
      filter.type = "lowpass";
      filter.frequency.value = 220;
      const gain = context.createGain();
      gain.gain.value = 0;
      source.connect(filter);
      filter.connect(gain);
      gain.connect(master);
      source.start();
      this.rollSource = source;
      this.rollFilter = filter;
      this.rollGain = gain;
    } catch {
      this.rollSource = null;
    }
  }

  rollUpdate(speed: number, gutter: boolean): void {
    if (!this.rollGain || !this.rollFilter || !this.context) return;
    const volume = this.muted ? 0 : Math.min(1, Math.max(0, speed / 800)) * (gutter ? 0.1 : 0.2);
    this.rollGain.gain.setTargetAtTime(volume, this.context.currentTime, 0.06);
    this.rollFilter.frequency.setTargetAtTime(160 + speed * 0.35, this.context.currentTime, 0.08);
  }

  rollStop(): void {
    const source = this.rollSource;
    const gain = this.rollGain;
    this.rollSource = null;
    this.rollGain = null;
    this.rollFilter = null;
    if (!source || !gain || !this.context) return;
    try {
      gain.gain.setTargetAtTime(0, this.context.currentTime, 0.05);
      setTimeout(() => {
        try {
          source.stop();
        } catch {
          /* already stopped */
        }
      }, 250);
    } catch {
      /* audio is decorative */
    }
  }

  dispose(): void {
    this.disposed = true;
    this.rollStop();
    try {
      this.context?.close();
    } catch {
      /* ignore */
    }
    this.context = null;
    this.master = null;
    this.noise = null;
  }

  private blip(
    freq: number,
    dur: number,
    type: OscillatorType,
    vol: number,
    delay = 0,
    glide = 0,
  ): void {
    const context = this.context;
    const master = this.master;
    if (!context || !master || this.muted) return;
    try {
      const t0 = context.currentTime + delay;
      const osc = context.createOscillator();
      const gain = context.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, t0);
      if (glide) osc.frequency.exponentialRampToValueAtTime(glide, t0 + dur);
      gain.gain.setValueAtTime(vol, t0);
      gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      osc.connect(gain);
      gain.connect(master);
      osc.start(t0);
      osc.stop(t0 + dur + 0.02);
    } catch {
      /* audio is decorative */
    }
  }

  private noiseBurst(dur: number, freq: number, vol: number, q = 1, delay = 0): void {
    const context = this.context;
    const master = this.master;
    const noise = this.noise;
    if (!context || !master || !noise || this.muted) return;
    try {
      const t0 = context.currentTime + delay;
      const source = context.createBufferSource();
      source.buffer = noise;
      const filter = context.createBiquadFilter();
      filter.type = "bandpass";
      filter.frequency.value = freq;
      filter.Q.value = q;
      const gain = context.createGain();
      gain.gain.setValueAtTime(vol, t0);
      gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      source.connect(filter);
      filter.connect(gain);
      gain.connect(master);
      source.start(t0);
      source.stop(t0 + dur + 0.02);
    } catch {
      /* audio is decorative */
    }
  }
}
