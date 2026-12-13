type AudioContextCtor = new () => AudioContext;

const GESTURE_EVENTS = ["pointerdown", "keydown", "touchstart"] as const;

const trackedContexts = new Set<AudioContext>();
let listening = false;

function audioContextCtor(): AudioContextCtor | null {
  if (typeof AudioContext !== "undefined") return AudioContext;
  const legacy = (globalThis as { webkitAudioContext?: AudioContextCtor }).webkitAudioContext;
  return legacy ?? null;
}

function pruneClosedContexts(): void {
  for (const context of trackedContexts) {
    if (context.state === "closed") trackedContexts.delete(context);
  }
}

async function attemptUnlock(): Promise<void> {
  pruneClosedContexts();
  const contexts = [...trackedContexts];
  await Promise.allSettled(
    contexts.map(async (context) => {
      if (context.state === "suspended") await context.resume();
    }),
  );
  if (contexts.every((context) => context.state === "running")) stopListening();
}

function startListening(): void {
  if (listening || typeof document === "undefined") return;
  listening = true;
  for (const type of GESTURE_EVENTS) {
    document.addEventListener(type, handleGesture, { capture: true, passive: true });
  }
}

function stopListening(): void {
  if (!listening) return;
  listening = false;
  for (const type of GESTURE_EVENTS) {
    document.removeEventListener(type, handleGesture, { capture: true });
  }
}

function handleGesture(): void {
  void attemptUnlock();
}

/**
 * Creates a game-owned AudioContext through the right constructor and tracks
 * it, so the next user gesture resumes it on iOS/Android autoplay policies.
 * The caller keeps ownership and may close it when the game unmounts.
 */
export function createAudioContext(): AudioContext | null {
  const Ctor = audioContextCtor();
  if (!Ctor) return null;
  try {
    const context = new Ctor();
    resumeAudioOnGesture(context);
    return context;
  } catch {
    // Browsers cap the number of live contexts; stay silent instead of crashing.
    return null;
  }
}

/** Registers a context created elsewhere (e.g. a legacy webkit fallback). */
export function resumeAudioOnGesture(context: AudioContext): void {
  if (context.state === "running") return;
  trackedContexts.add(context);
  startListening();
}

/** Attempts the unlock now, for callers already inside a gesture handler. */
export async function unlockAudio(): Promise<void> {
  await attemptUnlock();
}

export function resetAudioUnlockForTests(): void {
  stopListening();
  trackedContexts.clear();
}
