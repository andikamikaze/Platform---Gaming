// @vitest-environment happy-dom
import { describe, expect, it, vi } from "vitest";

// happy-dom has no canvas, so Phaser is replaced by tiny drawing stubs. This
// exercises the scene's create/layout/render/judge/restart code paths.
vi.mock("phaser", () => {
  class Node {
    x = 0;
    y = 0;
    add(..._args: unknown[]): this {
      return this;
    }
    setOrigin(..._args: unknown[]): this {
      return this;
    }
    setDepth(..._args: unknown[]): this {
      return this;
    }
    setPosition(x = 0, y = 0): this {
      this.x = x;
      this.y = y;
      return this;
    }
    setSize(..._args: unknown[]): this {
      return this;
    }
    setScale(..._args: unknown[]): this {
      return this;
    }
    setAlpha(..._args: unknown[]): this {
      return this;
    }
    setVisible(..._args: unknown[]): this {
      return this;
    }
    setText(..._args: unknown[]): this {
      return this;
    }
    setColor(..._args: unknown[]): this {
      return this;
    }
    setY(y = 0): this {
      this.y = y;
      return this;
    }
    setInteractive(..._args: unknown[]): this {
      return this;
    }
    on(..._args: unknown[]): this {
      return this;
    }
    clear(): this {
      return this;
    }
    fillStyle(..._args: unknown[]): this {
      return this;
    }
    fillRect(..._args: unknown[]): this {
      return this;
    }
  }

  class Scene {
    add = {
      tileSprite: (..._args: unknown[]): Node => new Node(),
      graphics: (..._args: unknown[]): Node => new Node(),
      text: (..._args: unknown[]): Node => new Node(),
      container: (..._args: unknown[]): Node => new Node(),
      rectangle: (..._args: unknown[]): Node => new Node(),
    };
    textures = { exists: (..._args: unknown[]): boolean => true };
    tweens = {
      add: (..._args: unknown[]): { remove: () => void } => ({ remove: () => undefined }),
    };
    time = {
      delayedCall: (..._args: unknown[]): { remove: () => void } => ({ remove: () => undefined }),
    };
    scale = {
      width: 900,
      height: 640,
      on: (..._args: unknown[]): void => undefined,
      off: (..._args: unknown[]): void => undefined,
    };
    input = {
      keyboard: {
        on: (..._args: unknown[]): void => undefined,
        off: (..._args: unknown[]): void => undefined,
      },
    };
    cameras = { main: { setBackgroundColor: (..._args: unknown[]): void => undefined } };
    events = { once: (..._args: unknown[]): void => undefined };
    scene = { pause: (): void => undefined, resume: (): void => undefined };

    constructor(_key?: string) {}
  }

  return {
    default: {
      Scene,
      Scenes: { Events: { SHUTDOWN: "shutdown" } },
    },
  };
});

import { GameShell } from "../../shell/GameShell";
import { pianoTilesGame } from "./index";
import type { PianoTilesScene } from "./scene";

function makeShell(): GameShell {
  return new GameShell({
    title: pianoTilesGame.meta.name,
    chips: pianoTilesGame.meta.hud?.map((chip) => ({
      key: chip.key,
      label: chip.label,
      value: chip.initial,
    })),
    pad: pianoTilesGame.meta.pad ?? null,
  });
}

describe("piano-tiles scene", () => {
  it("creates, renders, judges a tap and restarts without a canvas", () => {
    expect(pianoTilesGame.meta.pixelArt).toBe(true);
    const shell = makeShell();
    const game = pianoTilesGame.create({ shell });
    const scene = game.scenes[0] as PianoTilesScene | undefined;
    expect(scene).toBeDefined();
    if (!scene) return;

    scene.create();
    scene.update(0, 16);
    scene.update(0, 100);

    // Solo + auto-play drives the chart into the judge zone and taps it.
    scene.toggleMode();
    scene.toggleCheat("auto");
    for (let step = 0; step < 400 && scene.session.players[0].hits === 0; step += 1) {
      scene.update(0, 50);
    }
    expect(scene.session.players[0].hits).toBeGreaterThan(0);
    scene.toggleCheat("auto");

    // Back to VS mode so both strike rows render, then the navigation paths.
    scene.toggleMode();
    scene.restartLevel();
    scene.toggleCheat("hint");
    expect(scene.cheatEnabled("hint")).toBe(true);
    scene.goLevel(1);
    scene.goLevel(-1);
    scene.setPaused(true);
    scene.setPaused(false);
    scene.update(0, 16);
    scene.cheatWin();
    scene.nextLevel();
    scene.restartLevel();
    scene.newGame();

    game.destroy();
    shell.destroy();
  });
});
