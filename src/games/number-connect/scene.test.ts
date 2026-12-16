// @vitest-environment happy-dom
import { describe, expect, it, vi } from "vitest";

// happy-dom has no canvas, so Phaser is replaced by tiny drawing stubs. This
// exercises the scene's create/layout/draw/select/merge/restart code paths.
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
    setWordWrapWidth(): this {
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
import { numberConnectGame } from "./index";
import type { NumberConnectScene } from "./scene";
import type { Cell } from "./logic";
import type { NumberConnectSession } from "./session";

function makeShell(): GameShell {
  return new GameShell({
    title: numberConnectGame.meta.name,
    chips: numberConnectGame.meta.hud?.map((chip) => ({
      key: chip.key,
      label: chip.label,
      value: chip.initial,
    })),
    pad: numberConnectGame.meta.pad ?? null,
  });
}

describe("number-connect scene", () => {
  it("creates, draws, chains, merges and restarts without a canvas", () => {
    expect(numberConnectGame.meta.pixelArt).toBe(true);
    const shell = makeShell();
    const game = numberConnectGame.create({ shell });
    const scene = game.scenes[0] as NumberConnectScene | undefined;
    expect(scene).toBeDefined();
    if (!scene) return;

    scene.create();
    scene.update();

    const internals = scene as unknown as {
      session: NumberConnectSession;
      press(cell: Cell): void;
      submitMerge(): void;
      moveCursor(dr: number, dc: number): void;
      pickAtCursor(): void;
      undoSelection(): void;
      clearSelection(): void;
    };

    // Find an equal orthogonal pair on the starting board and merge it.
    const grid = internals.session.grid;
    let pair: [Cell, Cell] | null = null;
    for (let r = 0; r < grid.length && !pair; r += 1) {
      const row = grid[r];
      if (!row) continue;
      for (let c = 0; c < row.length && !pair; c += 1) {
        const value = row[c];
        if (value === undefined) continue;
        if (row[c + 1] === value) pair = [{ r, c }, { r, c: c + 1 }];
        else if (grid[r + 1]?.[c] === value) pair = [{ r, c }, { r: r + 1, c }];
      }
    }
    expect(pair).not.toBeNull();
    if (pair) {
      internals.press(pair[0]);
      internals.press(pair[1]);
      internals.submitMerge();
    }

    scene.hintCheat();
    scene.bestMoveCheat();
    scene.doubleCheat();
    scene.scoreCheat();
    scene.update();

    internals.moveCursor(1, 0);
    internals.pickAtCursor();
    internals.undoSelection();
    internals.clearSelection();

    scene.restartLevel();
    scene.nextLevel();
    scene.update();

    scene.setPaused(true);
    scene.setPaused(false);
    scene.update();

    game.destroy();
    shell.destroy();
  });
});
