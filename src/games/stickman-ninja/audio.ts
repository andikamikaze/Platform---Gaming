/*
 * Tiny WebAudio synth for Stickman Ninja, ported from the legacy game's
 * `beep`/`snd` helpers. Lives inside the game folder; the shared platform
 * audio service handles autoplay unlocking.
 */

import { createAudioContext } from "../../core/audio/unlock";

type Wave = OscillatorType;

export class NinjaAudio {
  muted = false;

  private ctx: AudioContext | null = null;

  private context(): AudioContext | null {
    if (this.muted) return null;
    this.ctx ??= createAudioContext();
    if (!this.ctx) return null;
    if (this.ctx.state === "suspended") void this.ctx.resume().catch(() => undefined);
    return this.ctx;
  }

  private beep(freq: number, dur: number, type: Wave = "sine", vol = 0.08, slide = 0): void {
    const ctx = this.context();
    if (!ctx) return;
    try {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      const t = ctx.currentTime;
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

  jump(): void {
    this.beep(340, 0.12, "square", 0.05, 180);
  }

  doubleJump(): void {
    this.beep(430, 0.12, "square", 0.05, 220);
  }

  coin(): void {
    this.beep(880, 0.1, "triangle", 0.06, 220);
  }

  ko(): void {
    this.beep(140, 0.16, "sawtooth", 0.09, -60);
  }

  alarm(): void {
    this.beep(660, 0.2, "square", 0.07, -300);
    window.setTimeout(() => this.beep(520, 0.25, "square", 0.06, -220), 140);
  }

  scroll(): void {
    this.beep(660, 0.1, "triangle", 0.07);
    window.setTimeout(() => this.beep(990, 0.14, "triangle", 0.07), 90);
  }

  win(): void {
    [523, 659, 784, 1046].forEach((f, i) => window.setTimeout(() => this.beep(f, 0.18, "triangle", 0.07), i * 110));
  }

  lose(): void {
    [392, 330, 262].forEach((f, i) => window.setTimeout(() => this.beep(f, 0.22, "sawtooth", 0.06), i * 150));
  }

  click(): void {
    this.beep(520, 0.05, "sine", 0.04);
  }

  stone(): void {
    this.beep(240, 0.08, "sine", 0.05, -80);
  }

  smoke(): void {
    this.beep(180, 0.25, "sine", 0.05, -60);
  }

  swing(): void {
    this.beep(320, 0.08, "triangle", 0.05, -180);
  }

  hit(): void {
    this.beep(120, 0.1, "square", 0.08, -40);
  }

  block(): void {
    this.beep(760, 0.08, "square", 0.06, -220);
  }

  checkpoint(): void {
    this.beep(760, 0.09, "sine", 0.05);
  }

  destroy(): void {
    if (!this.ctx) return;
    try {
      void this.ctx.close();
    } catch {
      /* already closed */
    }
    this.ctx = null;
  }
}
