// @vitest-environment happy-dom
import { describe, expect, it, vi } from "vitest";

// happy-dom has no canvas, so Phaser is replaced by tiny drawing stubs. This
// exercises the scene's create/layout/render/drop/hint/erase code paths.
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
    width = 48;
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
    setColor(): this {
      return this;
    }
    setFontSize(): this {
      return this;
    }
    setAlpha(): this {
      return this;
    }
    setScale(): this {
      return this;
    }
  }

  class Container {
    x: number;
    y: number;
    constructor(x = 0, y = 0) {
      this.x = x;
      this.y = y;
    }
    add(): this {
      return this;
    }
    removeAll(): this {
      return this;
    }
    setDepth(): this {
      return this;
    }
    setAlpha(): this {
      return this;
    }
    setScale(): this {
      return this;
    }
    setPosition(x: number, y: number): this {
      this.x = x;
      this.y = y;
      return this;
    }
    destroy(): void {}
  }

  class Scene {
    add = {
      graphics: () => new Graphics(),
      tileSprite: () => new TileSprite(),
      text: () => new Text(),
      container: (x?: number, y?: number) => new Container(x, y),
    };
    textures = {
      exists: () => false,
      createCanvas: () => ({
        context: { fillStyle: "", fillRect: () => undefined },
        refresh: () => undefined,
      }),
    };
    tweens = { add: () => ({ stop: () => undefined }), killAll: () => undefined };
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
import { numberMergeGame } from "./index";
import type { NumberMergeScene } from "./scene";
import type { NumberMergeSession } from "./session";

function makeShell(): GameShell {
  return new GameShell({
    title: numberMergeGame.meta.name,
    chips: numberMergeGame.meta.hud?.map((chip) => ({
      key: chip.key,
      label: chip.label,
      value: chip.initial,
    })),
    pad: numberMergeGame.meta.pad ?? null,
  });
}

describe("number-merge scene", () => {
  it("creates, drops, hints, erases and restarts without a canvas", () => {
    expect(numberMergeGame.meta.pixelArt).toBe(true);
    const shell = makeShell();
    const game = numberMergeGame.create({ shell });
    const scene = game.scenes[0] as NumberMergeScene | undefined;
    expect(scene).toBeDefined();
    if (!scene) return;

    scene.create();
    scene.update();

    // The mode dialog opens on start; close it so the board accepts drops.
    shell.hideDialog("modes");

    const internals = scene as unknown as {
      session: NumberMergeSession;
      layoutInfo: { left: number; top: number; cell: number; gap: number };
      drop(column: number): void;
      doHint(): void;
      enterErase(): void;
      onPointerMove(pointer: { x: number; y: number }): void;
      onPointerDown(pointer: { x: number; y: number }): void;
    };

    expect(internals.session.moves).toBe(0);
    internals.drop(0);
    expect(internals.session.moves).toBe(1);
    expect(internals.session.board[0]?.some((value) => value > 0)).toBe(true);

    internals.doHint();
    internals.enterErase();

    // Hover and erase the lowest block in column 0.
    const { left, top, cell, gap } = internals.layoutInfo;
    const x = left + Math.floor(cell / 2);
    const y = top + (8 - 1) * (cell + gap) + Math.floor(cell / 2);
    internals.onPointerMove({ x, y });
    internals.onPointerDown({ x, y });

    scene.update();
    scene.restartRun();
    scene.setPaused(true);
    scene.setPaused(false);
    scene.update();

    game.destroy();
    shell.destroy();
  });
});
