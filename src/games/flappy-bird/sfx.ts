/*
 * Tiny WebAudio synth for Flappy Bird. The engine runs Phaser with audio
 * disabled, so the game owns its four sounds: flap, score, hit and medal.
 * Nothing is preloaded and no audio file ships with the game.
 */
let context: AudioContext | null = null;

function audio(): AudioContext | null {
  if (typeof window === "undefined") return null;
  const ctor =
    window.AudioContext ??
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!ctor) return null;
  if (!context) context = new ctor();
  if (context.state === "suspended") void context.resume();
  return context;
}

function tone(
  ctx: AudioContext,
  freq: number,
  endFreq: number,
  duration: number,
  type: OscillatorType,
  gain: number,
  when = 0,
): void {
  const osc = ctx.createOscillator();
  const amp = ctx.createGain();
  const start = ctx.currentTime + when;
  osc.type = type;
  osc.frequency.setValueAtTime(Math.max(1, freq), start);
  osc.frequency.exponentialRampToValueAtTime(Math.max(1, endFreq), start + duration);
  amp.gain.setValueAtTime(Math.max(0.0001, gain), start);
  amp.gain.exponentialRampToValueAtTime(0.0001, start + duration);
  osc.connect(amp).connect(ctx.destination);
  osc.start(start);
  osc.stop(start + duration + 0.02);
}

export interface FlapSfx {
  /** Creates/resumes the context on the first user gesture. */
  unlock(): void;
  flap(): void;
  score(): void;
  hit(): void;
  medal(): void;
}

export function createSfx(isEnabled: () => boolean): FlapSfx {
  const play = (fn: (ctx: AudioContext) => void): void => {
    if (!isEnabled()) return;
    const ctx = audio();
    if (ctx) fn(ctx);
  };

  return {
    unlock(): void {
      if (isEnabled()) audio();
    },
    flap(): void {
      play((ctx) => {
        tone(ctx, 300, 520, 0.07, "square", 0.035);
      });
    },
    score(): void {
      play((ctx) => {
        tone(ctx, 660, 660, 0.06, "square", 0.03);
        tone(ctx, 880, 880, 0.07, "square", 0.03, 0.07);
      });
    },
    hit(): void {
      play((ctx) => {
        tone(ctx, 150, 38, 0.28, "sawtooth", 0.12);
        tone(ctx, 90, 30, 0.34, "triangle", 0.1, 0.03);
      });
    },
    medal(): void {
      play((ctx) => {
        [523, 659, 784, 1046].forEach((freq, index) => {
          tone(ctx, freq, freq, 0.14, "square", 0.045, index * 0.1);
        });
      });
    },
  };
}
