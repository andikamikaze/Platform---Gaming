// @vitest-environment happy-dom
import { describe, expect, it, vi } from "vitest";

// happy-dom has no canvas, so Phaser is replaced by tiny drawing stubs. This
// exercises the scene's create/layout/draw/tap/hint/cheat/restart code paths.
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
    destroy(): void {}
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
    destroy(): void {}
  }

  class Rectangle {
    input = null;
    setDepth(): this {
      return this;
    }
    setInteractive(): this {
      return this;
    }
    on(): this {
      return this;
    }
    setPosition(): this {
      return this;
    }
    setSize(): this {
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
      Math: { Clamp: (value: number, min: number, max: number) => Math.min(max, Math.max(min, value)) },
      Geom: { Rectangle: class {} },
    },
  };
});

import { GameShell } from "../../shell/GameShell";
import { blockPopGame } from "./index";
import type { BlockPopScene } from "./scene";

function makeShell(): GameShell {
  return new GameShell({
    title: blockPopGame.meta.name,
    chips: blockPopGame.meta.hud?.map((chip) => ({
      key: chip.key,
      label: chip.label,
      value: chip.initial,
    })),
    pad: blockPopGame.meta.pad ?? null,
  });
}

describe("block-pop scene", () => {
  it("creates, taps, hints, cheats and restarts without a canvas", () => {
    expect(blockPopGame.meta.pixelArt).toBe(true);
    const shell = makeShell();
    const game = blockPopGame.create({ shell });
    const scene = game.scenes[0] as BlockPopScene | undefined;
    expect(scene).toBeDefined();
    if (!scene) return;

    scene.create();
    // The first run opens the help dialog; close it so taps stay live.
    shell.hideDialog("help");
    scene.update();

    // Drive a tap through the scene's own input path.
    const internals = scene as unknown as { tapCell(index: number): void };
    internals.tapCell(40);
    internals.tapCell(0);

    scene.hint();
    scene.shuffle();
    scene.cheatMoves();
    scene.cheatScore();
    scene.cheatPower();
    scene.cheatClear();
    scene.update();

    scene.restartLevel();
    scene.nextLevel();
    scene.goHome();
    scene.update();

    scene.setPaused(true);
    scene.setPaused(false);
    scene.update();

    game.destroy();
    shell.destroy();
  });
});
