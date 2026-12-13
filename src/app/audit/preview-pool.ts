import type { GamePreview } from "../game-preview";

export interface PreviewPoolOptions {
  /** Concurrent live previews. Phaser instances are heavy, so this stays small. */
  max?: number;
  /** Injectable for tests. Defaults to the real game preview factory. */
  create?(id: string): Promise<GamePreview | null>;
}

interface PoolEntry {
  preview: GamePreview;
  container: HTMLElement;
}

/**
 * Caps how many game previews are mounted at once. Cards ask for a slot when
 * they scroll into view and release it when they leave, so a 199-game grid
 * never creates 199 Phaser instances.
 */
export class PreviewPool {
  readonly max: number;
  private readonly createPreview: (id: string) => Promise<GamePreview | null>;
  private readonly live = new Map<string, PoolEntry>();
  private readonly pending = new Map<string, Promise<GamePreview | null>>();
  private readonly listeners = new Set<() => void>();

  constructor(options: PreviewPoolOptions = {}) {
    this.max = Math.max(1, options.max ?? 6);
    this.createPreview =
      options.create ??
      (async (id) => {
        const { createGamePreview } = await import("../game-preview");
        return createGamePreview(id, { onExit: () => {} });
      });
  }

  size(): number {
    return this.live.size;
  }

  has(id: string): boolean {
    return this.live.has(id);
  }

  isPending(id: string): boolean {
    return this.pending.has(id);
  }

  hasCapacity(): boolean {
    return this.live.size < this.max;
  }

  previews(): GamePreview[] {
    return [...this.live.values()].map((entry) => entry.preview);
  }

  onChange(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  private emit(): void {
    for (const listener of this.listeners) listener();
  }

  /** Mounts the game when a slot is free; resolves null when full or unknown. */
  acquire(id: string, container: HTMLElement): Promise<GamePreview | null> {
    const existing = this.live.get(id);
    if (existing) {
      if (existing.container !== container) {
        container.replaceChildren(existing.preview.el);
        existing.container = container;
      }
      return Promise.resolve(existing.preview);
    }
    const inFlight = this.pending.get(id);
    if (inFlight) return inFlight;
    if (!this.hasCapacity()) return Promise.resolve(null);

    const task = (async () => {
      const preview = await this.createPreview(id);
      if (!preview) return null;
      // Another card may have taken the last slot while this one loaded.
      if (!this.hasCapacity() && !this.live.has(id)) {
        preview.destroy();
        return null;
      }
      container.replaceChildren(preview.el);
      preview.mount();
      this.live.set(id, { preview, container });
      this.emit();
      return preview;
    })().finally(() => this.pending.delete(id));

    this.pending.set(id, task);
    return task;
  }

  release(id: string): void {
    const entry = this.live.get(id);
    if (!entry) return;
    this.live.delete(id);
    try {
      entry.preview.destroy();
    } catch {
      /* teardown noise */
    }
    entry.preview.el.remove();
    entry.container.replaceChildren();
    this.emit();
  }

  releaseAll(): void {
    for (const id of [...this.live.keys()]) this.release(id);
  }
}
