// @vitest-environment happy-dom
import { describe, expect, it, vi } from "vitest";

// happy-dom has no canvas, so Phaser is replaced by tiny drawing stubs. This
// exercises the scene's create/layout/render/hint/restart code paths.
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
    tweens = {
      add: () => ({ stop: () => undefined }),
      killTweensOf: () => undefined,
    };
    time = { delayedCall: () => ({ remove: () => undefined }) };
    scale = { width: 900, height: 640, on: () => undefined, off: () => undefined };
    input = {
      on: () => undefined,
      off: () => undefined,
      keyboard: { on: () => undefined, off: () => undefined, removeAllListeners: () => undefined },
      mouse: { disableContextMenu: () => undefined },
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
import { shikakuGame } from "./index";
import type { ShikakuScene } from "./scene";
import type { ShikakuSession } from "./session";

function makeShell(): GameShell {
  return new GameShell({
    title: shikakuGame.meta.name,
    chips: shikakuGame.meta.hud?.map((chip) => ({
      key: chip.key,
      label: chip.label,
      value: chip.initial,
    })),
    pad: shikakuGame.meta.pad ?? null,
  });
}

describe("shikaku scene", () => {
  it("creates, draws, hints and restarts without a canvas", () => {
    expect(shikakuGame.meta.pixelArt).toBe(true);
    const shell = makeShell();
    const game = shikakuGame.create({ shell });
    const scene = game.scenes[0] as ShikakuScene | undefined;
    expect(scene).toBeDefined();
    if (!scene) return;

    scene.create();
    scene.update();

    const internals = scene as unknown as { session: ShikakuSession };
    expect(internals.session.level.w).toBe(5);

    // Hint and overlay toggles only touch the view.
    scene.hintCheat();
    scene.toggleSolution();
    scene.toggleSolution();

    // Erase mode toggles on and off.
    scene.toggleErase();
    scene.toggleErase();

    // Cheat placement draws one box, undo removes it.
    scene.stepCheat();
    expect(internals.session.placed).toHaveLength(1);
    scene.undo();
    expect(internals.session.placed).toHaveLength(0);

    // Solving finishes the level; the result dialog is scheduled.
    scene.solveCheat();
    expect(internals.session.over).toBe(true);

    scene.restartLevel();
    expect(internals.session.over).toBe(false);
    scene.nextLevel();
    scene.setPaused(true);
    scene.setPaused(false);
    scene.update();

    game.destroy();
    shell.destroy();
  });
});
