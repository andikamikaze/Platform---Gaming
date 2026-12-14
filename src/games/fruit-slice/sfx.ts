/*
 * Tiny WebAudio synth for Fruit Slice. The engine runs Phaser with audio
 * disabled, so the game owns its few sounds: a filtered noise swish for a cut,
 * a low thump for bombs, a ping for combos and a rising arpeggio for a win.
 * Nothing is preloaded and no audio files ship with the game.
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

function noise(ctx: AudioContext, duration: number, gain: number, cutoff: number): void {
  const frames = Math.max(1, Math.floor(ctx.sampleRate * duration));
  const buffer = ctx.createBuffer(1, frames, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let index = 0; index < frames; index += 1) {
    data[index] = (Math.random() * 2 - 1) * (1 - index / frames);
  }
  const source = ctx.createBufferSource();
  source.buffer = buffer;
  const filter = ctx.createBiquadFilter();
  filter.type = "bandpass";
  filter.frequency.value = cutoff;
  const amp = ctx.createGain();
  amp.gain.setValueAtTime(Math.max(0.0001, gain), ctx.currentTime);
  amp.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + duration);
  source.connect(filter).connect(amp).connect(ctx.destination);
  source.start();
}

export interface Sfx {
  /** Creates/resumes the context on the first user gesture. */
  unlock(): void;
  slice(): void;
  bomb(): void;
  combo(chain: number): void;
  win(): void;
}

export function createSfx(isEnabled: () => boolean): Sfx {
  const play = (fn: (ctx: AudioContext) => void): void => {
    if (!isEnabled()) return;
    const ctx = audio();
    if (ctx) fn(ctx);
  };

  return {
    unlock(): void {
      if (isEnabled()) audio();
    },
    slice(): void {
      play((ctx) => {
        noise(ctx, 0.08, 0.12, 1800);
        tone(ctx, 620, 920, 0.07, "triangle", 0.04);
      });
    },
    bomb(): void {
      play((ctx) => {
        noise(ctx, 0.35, 0.28, 360);
        tone(ctx, 95, 38, 0.4, "sawtooth", 0.16);
      });
    },
    combo(chain: number): void {
      play((ctx) => {
        const base = 440 + Math.min(chain, 12) * 55;
        tone(ctx, base, base * 1.4, 0.08, "square", 0.04);
      });
    },
    win(): void {
      play((ctx) => {
        [523, 659, 784, 1046].forEach((freq, index) => {
          tone(ctx, freq, freq, 0.18, "square", 0.06, index * 0.12);
        });
      });
    },
  };
}
