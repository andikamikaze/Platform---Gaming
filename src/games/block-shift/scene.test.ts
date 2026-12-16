// @vitest-environment happy-dom
import { describe, expect, it, vi } from "vitest";

// happy-dom has no canvas, so Phaser is replaced by tiny drawing stubs. This
// exercises the scene's create/layout/render/drag/assist code paths.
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
  }

  class Rectangle {
    setInteractive(): this {
      return this;
    }
    on(): this {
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
    setPosition(x: number, y: number): this {
      this.x = x;
      this.y = y;
      return this;
    }
  }

  class Scene {
    add = {
      graphics: () => new Graphics(),
      tileSprite: () => new TileSprite(),
      text: () => new Text(),
      rectangle: () => new Rectangle(),
      container: (x?: number, y?: number) => new Container(x, y),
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
      keyboard: { on: () => undefined, removeAllListeners: () => undefined },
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
      Math: { Clamp: (value: number, min: number, max: number) => Math.min(max, Math.max(min, value)) },
    },
  };
});

import { GameShell } from "../../shell/GameShell";
import { blockShiftGame } from "./index";
import type { BlockShiftScene } from "./scene";
import type { BlockShiftSession } from "./session";

function makeShell(): GameShell {
  return new GameShell({
    title: blockShiftGame.meta.name,
    chips: blockShiftGame.meta.hud?.map((chip) => ({
      key: chip.key,
      label: chip.label,
      value: chip.initial,
    })),
    pad: blockShiftGame.meta.pad ?? null,
  });
}

describe("block-shift scene", () => {
  it("creates, renders, drags, toggles assists and restarts without a canvas", () => {
    expect(blockShiftGame.meta.pixelArt).toBe(true);
    const shell = makeShell();
    const game = blockShiftGame.create({ shell });
    const scene = game.scenes[0] as BlockShiftScene | undefined;
    expect(scene).toBeDefined();
    if (!scene) return;

    scene.create();
    scene.update();

    const internals = scene as unknown as {
      session: BlockShiftSession;
      pointerDown(id: string, pointer: { id: number; x: number; y: number }): void;
      pointerUp(pointer: { id: number; x: number; y: number }): void;
    };
    expect(internals.session.board).toBeDefined();
    const target = internals.session.selected;

    // Selection cycling and the assist toggles re-render the tray.
    scene.cycleSelection();
    scene.toggleHint();
    expect(scene.hintOn).toBe(true);
    scene.toggleHint();
    expect(scene.hintOn).toBe(false);
    scene.toggleGhost();
    expect(scene.ghostOn).toBe(true);
    scene.toggleGhost();
    expect(scene.ghostOn).toBe(false);

    // Press and release a slab without moving: the drag wiring must not throw.
    internals.pointerDown(target, { id: 1, x: 20, y: 20 });
    internals.pointerUp({ id: 1, x: 20, y: 20 });

    // Undo with an empty history only toasts.
    scene.undo();
    scene.autoStep();
    scene.addLimit();
    scene.goLevel(1);
    scene.jumpToMode("classic");
    scene.restartLevel();

    scene.solveNow();
    expect(internals.session.winner).toBe(1);
    scene.nextLevel();
    expect(internals.session.winner).toBe(-1);

    scene.setPaused(true);
    scene.setPaused(false);
    scene.update();

    game.destroy();
    shell.destroy();
  });
});
