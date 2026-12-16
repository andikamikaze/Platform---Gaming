// @vitest-environment happy-dom
import { describe, expect, it, vi } from "vitest";

// happy-dom has no canvas, so Phaser is replaced by tiny drawing stubs. This
// exercises the scene's create/layout/draw/move/hint/cheat/restart code paths.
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
    setVisible(): this {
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
    setAlpha(): this {
      return this;
    }
  }

  class Container {
    constructor(_x?: number, _y?: number, _children?: unknown[]) {}
    add(): this {
      return this;
    }
    removeAll(): this {
      return this;
    }
    setPosition(): this {
      return this;
    }
    setAlpha(): this {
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
      container: () => new Container(),
    };
    textures = {
      exists: () => false,
      createCanvas: () => ({
        context: { fillStyle: "", fillRect: () => undefined },
        refresh: () => undefined,
      }),
    };
    tweens = { add: () => ({ stop: () => undefined }), killAll: () => undefined };
    time = { now: 0 };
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
import { mazeEscapeGame } from "./index";
import type { MazeEscapeScene } from "./scene";
import type { MazeSession } from "./session";

function makeShell(): GameShell {
  return new GameShell({
    title: mazeEscapeGame.meta.name,
    chips: mazeEscapeGame.meta.hud?.map((chip) => ({
      key: chip.key,
      label: chip.label,
      value: chip.initial,
    })),
    pad: mazeEscapeGame.meta.pad ?? null,
  });
}

describe("maze-escape scene", () => {
  it("creates, draws, moves, hints and restarts without a canvas", () => {
    expect(mazeEscapeGame.meta.pixelArt).toBe(true);
    const shell = makeShell();
    const game = mazeEscapeGame.create({ shell });
    const scene = game.scenes[0] as MazeEscapeScene | undefined;
    expect(scene).toBeDefined();
    if (!scene) return;

    scene.create();
    scene.update(0, 16);

    const internals = scene as unknown as {
      session: MazeSession;
      moves: number;
      onPointerMove(pointer: { x: number; y: number }): void;
    };
    expect(internals.session.maze.cols).toBe(11);

    // One real step: the marker tween runs and the MOVES well ticks.
    expect(internals.session.move("right")).toBe(true);
    scene.update(0, 16);
    expect(internals.moves).toBe(1);

    internals.onPointerMove({ x: 10, y: 10 });

    scene.hint();
    scene.toggleCheat("path");
    scene.toggleCheat("map");
    scene.toggleCheat("wallhack");
    scene.toggleCheat("shield");
    expect(scene.cheatState.path).toBe(true);
    scene.collectGemsCheat();
    scene.update(0, 16);

    // Warp clears the level and opens the result dialog; restart resets it.
    scene.warpCheat();
    expect(shell.isDialogOpen("result")).toBe(true);
    scene.restartLevel();
    expect(shell.isDialogOpen("result")).toBe(false);
    expect(internals.session.status).toBe("playing");

    scene.nextLevel();
    scene.setPaused(true);
    scene.setPaused(false);
    scene.update(0, 16);

    game.destroy();
    shell.destroy();
  });
});
