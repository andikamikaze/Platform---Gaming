// @vitest-environment happy-dom
import { describe, expect, it, vi } from "vitest";

// happy-dom has no canvas, so Phaser is replaced by tiny drawing stubs. This
// exercises the scene's create/layout/draw/move/undo/hint/dialog code paths.
vi.mock("phaser", () => {
  class Graphics {
    setDepth(): this {
      return this;
    }
    clear(): this {
      return this;
    }
    fillStyle(): this {
      return this;
    }
    fillRect(): this {
      return this;
    }
    setAlpha(): this {
      return this;
    }
  }

  class TileSprite {
    setOrigin(): this {
      return this;
    }
    setDepth(): this {
      return this;
    }
    setPosition(): this {
      return this;
    }
    setSize(): this {
      return this;
    }
  }

  class Text {
    setOrigin(): this {
      return this;
    }
    setDepth(): this {
      return this;
    }
    setPosition(): this {
      return this;
    }
    setText(): this {
      return this;
    }
    setColor(): this {
      return this;
    }
    setFontSize(): this {
      return this;
    }
    setVisible(): this {
      return this;
    }
  }

  class Scene {
    add = {
      graphics: () => new Graphics(),
      tileSprite: () => new TileSprite(),
      text: () => new Text(),
    };
    textures = {
      exists: () => false,
      createCanvas: () => ({
        context: { fillStyle: "", fillRect: () => undefined },
        refresh: () => undefined,
      }),
    };
    tweens = { add: () => ({ stop: () => undefined }), killTweensOf: () => undefined };
    time = { delayedCall: () => ({ remove: () => undefined }) };
    scale = { width: 900, height: 640, on: () => undefined, off: () => undefined };
    input = {
      on: () => undefined,
      off: () => undefined,
      keyboard: { on: () => undefined, off: () => undefined, removeAllListeners: () => undefined },
    };
    cameras = { main: { setBackgroundColor: () => undefined } };
    events = { once: () => undefined };
    scene = { pause: () => undefined, resume: () => undefined };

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
import { pusherSquareGame } from "./index";
import type { Direction } from "./logic";
import type { PusherScene } from "./scene";

function makeShell(): GameShell {
  return new GameShell({
    title: pusherSquareGame.meta.name,
    chips: pusherSquareGame.meta.hud?.map((chip) => ({
      key: chip.key,
      label: chip.label,
      value: chip.initial,
    })),
    pad: pusherSquareGame.meta.pad ?? null,
  });
}

describe("pusher-square scene", () => {
  it("creates, draws, moves, undoes, hints and switches levels without a canvas", () => {
    expect(pusherSquareGame.meta.pixelArt).toBe(true);
    const shell = makeShell();
    const game = pusherSquareGame.create({ shell });
    const scene = game.scenes[0] as PusherScene | undefined;
    expect(scene).toBeDefined();
    if (!scene) return;

    scene.create();
    scene.update();

    // Walk right twice on level 1, then rewind through the session history.
    const internals = scene as unknown as { tryMove(direction: Direction): void; pushes: number };
    internals.tryMove("right");
    internals.tryMove("right");
    expect(internals.pushes).toBe(0);
    scene.undo();
    scene.undo();

    scene.showHint();
    scene.update();

    scene.restartLevel();
    scene.nextLevel();
    scene.update();

    scene.setPaused(true);
    scene.setPaused(false);

    scene.openLevels();
    expect(shell.isDialogOpen("levels")).toBe(true);
    shell.hideDialog("levels");

    scene.unlockCheat();
    expect(shell.isDialogOpen("levels")).toBe(true);
    shell.hideDialog("levels");

    scene.skipCheat();
    scene.solveCheat();
    scene.update();

    game.destroy();
    shell.destroy();
  });
});
