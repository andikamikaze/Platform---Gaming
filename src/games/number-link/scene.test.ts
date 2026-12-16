// @vitest-environment happy-dom
import { describe, expect, it, vi } from "vitest";

// happy-dom has no canvas, so Phaser is replaced by tiny drawing stubs. This
// exercises the scene's create/layout/draw/pointer/hint/restart code paths.
vi.mock("phaser", () => {
  class Graphics {
    setDepth(): this {
      return this;
    }
    setAlpha(): this {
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
    destroy(): void {}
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
    tweens = { add: () => ({ stop: () => undefined }) };
    time = { delayedCall: () => ({ remove: () => undefined }) };
    scale = { width: 900, height: 640, on: () => undefined, off: () => undefined };
    input = {
      on: () => undefined,
      off: () => undefined,
      keyboard: { on: () => undefined, off: () => undefined, removeAllListeners: () => undefined },
      mouse: { disableContextMenu: () => undefined },
    };
    cameras = { main: { setBackgroundColor: () => undefined, shake: () => undefined } };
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
import { numberLinkGame } from "./index";
import type { Cell } from "./logic";
import type { NumberLinkScene } from "./scene";
import type { NumberLinkSession } from "./session";

interface SceneInternals {
  origin: { left: number; top: number; cell: number };
  session: NumberLinkSession;
  metrics: { wells: unknown[] };
  onPointerDown(pointer: { id: number; x: number; y: number }): void;
  onPointerMove(pointer: { id: number; x: number; y: number }): void;
  onPointerUp(pointer: { id: number; x: number; y: number }): void;
}

function makeShell(): GameShell {
  return new GameShell({
    title: numberLinkGame.meta.name,
    chips: numberLinkGame.meta.hud?.map((chip) => ({
      key: chip.key,
      label: chip.label,
      value: chip.initial,
    })),
    pad: numberLinkGame.meta.pad ?? null,
  });
}

describe("number-link scene", () => {
  it("creates, draws, drags a path and resets without a canvas", () => {
    expect(numberLinkGame.meta.pixelArt).toBe(true);
    const shell = makeShell();
    const game = numberLinkGame.create({ shell });
    const scene = game.scenes[0] as NumberLinkScene | undefined;
    expect(scene).toBeDefined();
    if (!scene) return;

    scene.create();
    scene.update();

    const internals = scene as unknown as SceneInternals;
    expect(internals.metrics.wells).toHaveLength(4);

    const at = (cell: Cell): { id: number; x: number; y: number } => ({
      id: 1,
      x: internals.origin.left + cell[1] * internals.origin.cell + Math.floor(internals.origin.cell / 2),
      y: internals.origin.top + cell[0] * internals.origin.cell + Math.floor(internals.origin.cell / 2),
    });

    // Level 1 pair 1 runs [0,0] -> [0,2]: drag the whole path in one gesture.
    internals.onPointerDown(at([0, 0]));
    internals.onPointerMove(at([0, 2]));
    internals.onPointerUp(at([0, 2]));
    expect(internals.session.paths[1]).toHaveLength(3);

    scene.undo();
    expect(internals.session.paths[1]).toBeUndefined();

    // Hint completes one pair; reveal completes the rest and wins the level.
    scene.hint();
    scene.revealPath();
    expect(internals.session.over).toBe(true);

    scene.restartLevel();
    scene.nextLevel();
    scene.showSolution();
    scene.nextLevel();
    scene.setPaused(true);
    scene.setPaused(false);
    scene.update();

    game.destroy();
    shell.destroy();
  });
});
