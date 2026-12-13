/*
 * Tiny WebAudio cues for Word Finder. No assets: short oscillator envelopes,
 * respecting the game's sound setting.
 */
import { createAudioContext } from "../../core/audio/unlock";

export type SoundName = "tap" | "found" | "bonus" | "invalid" | "hint" | "complete";

interface Note {
  from: number;
  to: number;
  duration: number;
  type: OscillatorType;
  gain: number;
}

const NOTES: Record<SoundName, readonly Note[]> = {
  tap: [{ from: 520, to: 520, duration: 0.05, type: "sine", gain: 0.05 }],
  found: [
    { from: 660, to: 660, duration: 0.09, type: "triangle", gain: 0.09 },
    { from: 880, to: 880, duration: 0.12, type: "triangle", gain: 0.08 },
  ],
  bonus: [
    { from: 880, to: 880, duration: 0.07, type: "sine", gain: 0.07 },
    { from: 1100, to: 1100, duration: 0.1, type: "sine", gain: 0.06 },
  ],
  invalid: [{ from: 200, to: 140, duration: 0.16, type: "sawtooth", gain: 0.05 }],
  hint: [{ from: 740, to: 980, duration: 0.14, type: "triangle", gain: 0.06 }],
  complete: [
    { from: 523, to: 523, duration: 0.1, type: "triangle", gain: 0.08 },
    { from: 659, to: 659, duration: 0.1, type: "triangle", gain: 0.08 },
    { from: 784, to: 784, duration: 0.1, type: "triangle", gain: 0.08 },
    { from: 1046, to: 1046, duration: 0.22, type: "triangle", gain: 0.09 },
  ],
};

export class WordFinderAudio {
  enabled = true;
  private context: AudioContext | null = null;

  play(name: SoundName): void {
    if (!this.enabled) return;
    this.context ??= createAudioContext();
    const context = this.context;
    if (!context) return;
    void context.resume().catch(() => undefined);

    let offset = 0;
    for (const note of NOTES[name]) {
      const start = context.currentTime + offset;
      const oscillator = context.createOscillator();
      const gain = context.createGain();
      oscillator.type = note.type;
      oscillator.frequency.setValueAtTime(note.from, start);
      if (note.to !== note.from) {
        oscillator.frequency.exponentialRampToValueAtTime(note.to, start + note.duration);
      }
      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.exponentialRampToValueAtTime(note.gain, start + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + note.duration);
      oscillator.connect(gain).connect(context.destination);
      oscillator.start(start);
      oscillator.stop(start + note.duration + 0.03);
      offset += note.duration * 0.85;
    }
  }

  destroy(): void {
    const context = this.context;
    this.context = null;
    if (context) void context.close().catch(() => undefined);
  }
}
