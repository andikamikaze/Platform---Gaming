// @vitest-environment happy-dom
import { describe, expect, it, vi } from "vitest";

// happy-dom has no canvas, so Phaser is replaced by tiny drawing stubs. This
// exercises the scene's create/layout/render/hint/cheat/restart code paths and
// records drawn colours so the dithered drag ghost can be asserted.
const pixelLog = vi.hoisted(() => ({ colors: [] as number[] }));

vi.mock("phaser", () => {
  class Graphics {
    setDepth(): this {
      return this;
    }
    clear(): this {
      return this;
    }
    fillStyle(color: number): this {
      pixelLog.colors.push(color);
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
    setVisible(): this {
      return this;
    }
    setPosition(): this {
      return this;
    }
    setText(): this {
      return this;
    }
    setAlpha(): this {
      return this;
    }
    setFontSize(): this {
      return this;
    }
  }

  class Rectangle {
    setDepth(): this {
      return this;
    }
    setPosition(): this {
      return this;
    }
    setSize(): this {
      return this;
    }
    setInteractive(): this {
      return this;
    }
    on(): this {
      return this;
    }
  }

  class Container {
    constructor(_x?: number, _y?: number) {}
    add(): this {
      return this;
    }
    removeAll(): this {
      return this;
    }
    setDepth(): this {
      return this;
    }
    setPosition(): this {
      return this;
    }
    setAlpha(): this {
      return this;
    }
    destroy(): void {}
  }

  class Scene {
    add = {
      graphics: () => new Graphics(),
      tileSprite: () => new TileSprite(),
      text: () => new Text(),
      rectangle: () => new Rectangle(),
      container: () => new Container(),
    };
    textures = {
      exists: () => false,
      createCanvas: () => ({
        context: { fillStyle: "", fillRect: () => undefined },
        refresh: () => undefined,
      }),
    };
    time = { now: 0, delayedCall: () => ({ remove: () => undefined }) };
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

import { VGA } from "../../engine/pixel";
import { GameShell } from "../../shell/GameShell";
import { blockPuzzleGame } from "./index";
import type { BlockPuzzleScene } from "./scene";

function makeShell(): GameShell {
  return new GameShell({
    title: blockPuzzleGame.meta.name,
    chips: blockPuzzleGame.meta.hud?.map((chip) => ({
      key: chip.key,
      label: chip.label,
      value: chip.initial,
    })),
    pad: blockPuzzleGame.meta.pad ?? null,
  });
}

describe("block-puzzle scene", () => {
  it("creates, renders, hints and restarts without a canvas", () => {
    expect(blockPuzzleGame.meta.pixelArt).toBe(true);
    const shell = makeShell();
    const game = blockPuzzleGame.create({ shell });
    const scene = game.scenes[0] as BlockPuzzleScene | undefined;
    expect(scene).toBeDefined();
    if (!scene) return;

    scene.create();
    scene.update();

    // Nothing selected yet: transforms are no-ops.
    scene.rotateSelected();
    scene.flipSelected();

    scene.hint();
    scene.revealCheat();
    scene.toggleColorBlind();
    scene.toggleColorBlind();
    scene.undo();

    scene.restartLevel();
    scene.solveCheat();
    scene.nextLevel();
    scene.goHome();
    scene.setPaused(true);
    scene.setPaused(false);
    scene.update();

    game.destroy();
    shell.destroy();
  });

  it("draws the dithered drag ghost over the board", () => {
    const shell = makeShell();
    const game = blockPuzzleGame.create({ shell });
    const scene = game.scenes[0] as BlockPuzzleScene | undefined;
    expect(scene).toBeDefined();
    if (!scene) return;
    scene.create();

    const internals = scene as unknown as {
      pointerDown(
        id: string,
        from: "tray" | "board",
        dr: number,
        dc: number,
        pointer: { x: number; y: number; id: number },
      ): void;
      pointerMove(pointer: { x: number; y: number; id: number }): void;
    };

    // Start a drag from the first tray cell and hover over the board corner.
    pixelLog.colors.length = 0;
    internals.pointerDown("GS", "tray", 0, 0, { x: 100, y: 100, id: 1 });
    internals.pointerMove({ x: 130, y: 130, id: 1 });

    // The invalid-target ghost dithers red cells with magenta, which no other
    // element in the scene uses.
    expect(pixelLog.colors).toContain(VGA.magenta);

    game.destroy();
    shell.destroy();
  });
});
