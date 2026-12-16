// @vitest-environment happy-dom
import { describe, expect, it, vi } from "vitest";

// happy-dom has no canvas, so Phaser is replaced by tiny drawing stubs. This
// exercises the block-fill scene's create/layout/draw/pointer/restart paths.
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
      keyboard: {
        on: () => undefined,
        off: () => undefined,
        removeAllListeners: () => undefined,
        addCapture: () => undefined,
      },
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
import { blockFillGame } from "./index";
import type { BlockFillScene } from "./scene";
import type { BlockFillSession } from "./session";

function makeShell(): GameShell {
  return new GameShell({
    title: blockFillGame.meta.name,
    chips: blockFillGame.meta.hud?.map((chip) => ({
      key: chip.key,
      label: chip.label,
      value: chip.initial,
    })),
    pad: blockFillGame.meta.pad ?? null,
  });
}

describe("block-fill scene", () => {
  it("creates, draws, drags a stroke and restarts without a canvas", () => {
    expect(blockFillGame.meta.pixelArt).toBe(true);
    const shell = makeShell();
    const game = blockFillGame.create({ shell });
    const scene = game.scenes[0] as BlockFillScene | undefined;
    expect(scene).toBeDefined();
    if (!scene) return;

    scene.create();
    scene.update();

    const internals = scene as unknown as {
      metrics: { left: number; top: number; cell: number };
      onPointerDown(pointer: { x: number; y: number }): void;
      onPointerMove(pointer: { x: number; y: number }): void;
      onPointerUp(): void;
      session: BlockFillSession;
    };
    const level = internals.session.level;
    const { left, top, cell } = internals.metrics;
    const centre = (index: number): { x: number; y: number } => ({
      x: left + (index % level.width) * cell + Math.floor(cell / 2),
      y: top + Math.floor(index / level.width) * cell + Math.floor(cell / 2),
    });

    // Pointer down on START begins the stroke; move one cell right.
    internals.onPointerDown(centre(level.start));
    expect(internals.session.path).toEqual([level.start]);
    const neighbour = level.start + 1;
    internals.onPointerMove(centre(neighbour));
    internals.onPointerUp();
    expect(internals.session.path.length).toBe(2);

    scene.undoMove();
    scene.hintCheat();
    scene.toggleGhostCheat();
    expect(scene.ghostOn).toBe(true);
    scene.clearCheat();
    scene.solveCheat();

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
