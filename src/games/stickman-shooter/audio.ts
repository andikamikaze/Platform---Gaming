/*
 * Tiny WebAudio synth for Stickman Shooter. No assets: short oscillator
 * blips plus filtered noise bursts for gunshots and explosions. Every call
 * is a no-op when the browser blocks audio, and the mute toggle silences
 * the whole thing without touching the simulation.
 */

import { createAudioContext } from "../../core/audio/unlock";

type Wave = OscillatorType;

export class ShooterAudio {
  muted = false;

  private ctx: AudioContext | null = null;
  private noise: AudioBuffer | null = null;

  private context(): AudioContext | null {
    if (this.muted) return null;
    this.ctx ??= createAudioContext();
    if (!this.ctx) return null;
    if (this.ctx.state === "suspended") void this.ctx.resume().catch(() => undefined);
    return this.ctx;
  }

  private beep(freq: number, dur: number, type: Wave = "sine", vol = 0.06, slide = 0, delay = 0): void {
    const ctx = this.context();
    if (!ctx) return;
    try {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      const t = ctx.currentTime + delay;
      osc.type = type;
      osc.frequency.setValueAtTime(freq, t);
      if (slide) osc.frequency.exponentialRampToValueAtTime(Math.max(30, freq + slide), t + dur);
      gain.gain.setValueAtTime(vol, t);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      osc.connect(gain).connect(ctx.destination);
      osc.start(t);
      osc.stop(t + dur + 0.02);
    } catch {
      /* audio unavailable */
    }
  }

  private noiseBurst(dur: number, freq: number, vol: number, delay = 0): void {
    const ctx = this.context();
    if (!ctx) return;
    try {
      this.noise ??= (() => {
        const buffer = ctx.createBuffer(1, ctx.sampleRate * 0.5, ctx.sampleRate);
        const data = buffer.getChannelData(0);
        for (let i = 0; i < data.length; i += 1) data[i] = Math.random() * 2 - 1;
        return buffer;
      })();
      const src = ctx.createBufferSource();
      const filter = ctx.createBiquadFilter();
      const gain = ctx.createGain();
      const t = ctx.currentTime + delay;
      src.buffer = this.noise;
      filter.type = "lowpass";
      filter.frequency.value = freq;
      gain.gain.setValueAtTime(vol, t);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      src.connect(filter).connect(gain).connect(ctx.destination);
      src.start(t);
      src.stop(t + dur + 0.02);
    } catch {
      /* audio unavailable */
    }
  }

  toggleMuted(): boolean {
    this.muted = !this.muted;
    return this.muted;
  }

  shot(heavy = false): void {
    this.noiseBurst(heavy ? 0.16 : 0.08, heavy ? 900 : 1800, heavy ? 0.16 : 0.1);
    this.beep(heavy ? 90 : 150, 0.08, "square", 0.05, -60);
  }

  hit(head = false): void {
    this.beep(head ? 240 : 160, 0.06, "square", 0.05, -60);
    if (head) this.beep(720, 0.08, "triangle", 0.05, 220);
  }

  block(): void {
    this.beep(760, 0.08, "square", 0.05, -220);
  }

  jump(): void {
    this.beep(300, 0.1, "square", 0.04, 160);
  }

  nade(): void {
    this.beep(260, 0.08, "triangle", 0.04, 120);
  }

  dash(): void {
    this.noiseBurst(0.08, 2400, 0.05);
    this.beep(520, 0.06, "square", 0.03, -220);
  }

  reload(): void {
    this.beep(420, 0.05, "square", 0.04);
    this.beep(300, 0.05, "square", 0.04, 0, 0.08);
  }

  pickup(): void {
    this.beep(660, 0.08, "triangle", 0.05);
    this.beep(990, 0.1, "triangle", 0.05, 0, 0.07);
  }

  boom(): void {
    this.noiseBurst(0.3, 420, 0.22);
    this.beep(70, 0.25, "sawtooth", 0.08, -30);
  }

  crate(): void {
    this.noiseBurst(0.1, 800, 0.08);
    this.beep(120, 0.08, "square", 0.03, -40);
  }

  ko(): void {
    this.beep(140, 0.2, "sawtooth", 0.08, -60);
  }

  win(): void {
    [523, 659, 784, 1046].forEach((freq, index) => this.beep(freq, 0.16, "triangle", 0.06, 0, index * 0.1));
  }

  lose(): void {
    [392, 330, 262].forEach((freq, index) => this.beep(freq, 0.2, "sawtooth", 0.05, 0, index * 0.13));
  }

  destroy(): void {
    if (!this.ctx) return;
    try {
      void this.ctx.close();
    } catch {
      /* already closed */
    }
    this.ctx = null;
    this.noise = null;
  }
}
