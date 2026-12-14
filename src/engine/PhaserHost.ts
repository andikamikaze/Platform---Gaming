import Phaser from "phaser";

export interface PhaserHostOptions {
  parent: HTMLElement;
  scenes: Phaser.Scene[];
  backgroundColor?: string;
  /** Nearest-neighbour rendering for pixel-art games. */
  pixelArt?: boolean;
}

export interface PhaserDiagnostics {
  /** Keys of scenes that are currently running (not sleeping/paused). */
  runningScenes: string[];
  fps: number;
  frame: number;
  width: number;
  height: number;
  hasCanvas: boolean;
}

/**
 * Owns one Phaser.Game instance for the currently mounted game.
 * Destroying keeps Phaser's core plugins alive so another game can mount
 * later on the same page (see Phaser.Game#destroy noReturn semantics).
 */
export class PhaserHost {
  private game: Phaser.Game | null = null;
  private resizeObserver: ResizeObserver | null = null;

  mount({ parent, scenes, backgroundColor = "#0b1120", pixelArt = false }: PhaserHostOptions): void {
    if (this.game) this.destroy();
    this.game = new Phaser.Game({
      type: Phaser.AUTO,
      parent,
      backgroundColor,
      scale: {
        mode: Phaser.Scale.RESIZE,
        autoCenter: Phaser.Scale.CENTER_BOTH,
        width: parent.clientWidth || 960,
        height: parent.clientHeight || 540,
      },
      render: pixelArt ? { pixelArt: true } : { antialias: true },
      // Audio is wired later through the shared audio service; disabling it
      // avoids a closed AudioContext when games mount/unmount across routes.
      audio: { noAudio: true },
      scene: scenes,
    });

    // RESIZE mode follows window resizes; a layout change inside the page
    // (HUD rail opening, touch pad becoming a footer) needs an explicit nudge.
    if (typeof ResizeObserver !== "undefined") {
      this.resizeObserver = new ResizeObserver(() => {
        const game = this.game;
        if (!game) return;
        const width = parent.clientWidth;
        const height = parent.clientHeight;
        if (width <= 0 || height <= 0) return;
        // Always re-assert the DOM size: Phaser's own poll can update its
        // cached parent size without refreshing the canvas.
        game.scale.setParentSize(width, height);
      });
      this.resizeObserver.observe(parent);
    }
  }

  /** Snapshot for diagnostics: proves the scene loop is alive. */
  getDiagnostics(): PhaserDiagnostics | null {
    const game = this.game;
    if (!game) return null;
    return {
      runningScenes: game.scene.getScenes(true).map((scene) => scene.scene.key),
      fps: game.loop.actualFps,
      frame: game.loop.frame,
      width: game.scale.width,
      height: game.scale.height,
      hasCanvas: Boolean(game.canvas),
    };
  }

  /**
   * Advances the Phaser loop by hand. Browsers throttle requestAnimationFrame
   * for occluded/minimised windows, which freezes embedded previews;
   * pumping keeps update+render honest without waiting on RAF.
   */
  pump(frames = 1): number {
    const loop = this.game?.loop;
    if (!loop) return 0;
    for (let index = 0; index < frames; index += 1) loop.step(performance.now());
    return loop.frame;
  }

  /**
   * Suspends Phaser pointer/keyboard input while a DOM menu owns the screen.
   * DOM controls keep working because only the scene plugins are disabled.
   */
  setInputEnabled(enabled: boolean): void {
    const game = this.game;
    if (!game) return;
    for (const scene of game.scene.getScenes(true)) {
      scene.input.enabled = enabled;
      if (scene.input.keyboard) scene.input.keyboard.enabled = enabled;
    }
  }

  destroy(): void {
    const game = this.game;
    if (!game) return;
    this.game = null;
    this.resizeObserver?.disconnect();
    this.resizeObserver = null;
    game.destroy(true, false);
    // Phaser defers destroy() to the next frame. Previews mount games
    // back-to-back, so finish now or the next game races the old teardown.
    if (game.isBooted) {
      (game as unknown as { runDestroy(): void }).runDestroy();
    }
  }
}
