import Phaser from "phaser";

export interface PhaserHostOptions {
  parent: HTMLElement;
  scenes: Phaser.Scene[];
  backgroundColor?: string;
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

  mount({ parent, scenes, backgroundColor = "#0b1120" }: PhaserHostOptions): void {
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
      render: { antialias: true },
      // Audio is wired later through the shared audio service; disabling it
      // avoids a closed AudioContext when games mount/unmount across routes.
      audio: { noAudio: true },
      scene: scenes,
    });
  }

  /** Snapshot for the audit runner: proves the scene loop is alive. */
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
   * for occluded/minimised windows, which freezes embedded audit previews;
   * pumping keeps update+render honest without waiting on RAF.
   */
  pump(frames = 1): number {
    const loop = this.game?.loop;
    if (!loop) return 0;
    for (let index = 0; index < frames; index += 1) loop.step(performance.now());
    return loop.frame;
  }

  destroy(): void {
    const game = this.game;
    if (!game) return;
    this.game = null;
    game.destroy(true, false);
    // Phaser defers destroy() to the next frame. The audit mounts games
    // back-to-back, so finish now or the next game races the old teardown.
    if (game.isBooted) {
      (game as unknown as { runDestroy(): void }).runDestroy();
    }
  }
}
