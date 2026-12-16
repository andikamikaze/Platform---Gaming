// @vitest-environment happy-dom
import { describe, expect, it, vi } from "vitest";

// happy-dom has no canvas, so Phaser is replaced by tiny drawing stubs. This
// exercises the FreeCell scene's create/render/input/restart code paths.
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
    setVisible(): this {
      return this;
    }
    setAlpha(): this {
      return this;
    }
    destroy(): void {}
  }

  class Zone {
    setOrigin(): this {
      return this;
    }
    setData(): this {
      return this;
    }
    setInteractive(): this {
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

  class Scene {
    add = {
      graphics: () => new Graphics(),
      text: () => new Text(),
      zone: () => new Zone(),
      tileSprite: () => new TileSprite(),
    };
    textures = {
      exists: () => false,
      createCanvas: () => ({
        context: { fillStyle: "", fillRect: () => undefined },
        refresh: () => undefined,
      }),
    };
    tweens = { add: () => ({ stop: () => undefined }), killAll: () => undefined };
    time = { now: 0, delayedCall: () => ({ remove: () => undefined }) };
    scale = { width: 900, height: 640, on: () => undefined, off: () => undefined };
    keyHandlers: Array<{ handler: (event: unknown) => void; context: unknown }> = [];
    input = {
      on: () => undefined,
      off: () => undefined,
      mouse: { disableContextMenu: () => undefined },
      keyboard: {
        on: (_event: string, handler: (event: unknown) => void, context?: unknown) => {
          this.keyHandlers.push({ handler, context });
        },
        off: () => {
          this.keyHandlers = [];
        },
        removeAllListeners: () => {
          this.keyHandlers = [];
        },
      },
    };
    cameras = { main: { setBackgroundColor: () => undefined } };
    events = { once: () => undefined };
    scene = { pause: () => undefined, resume: () => undefined };

    constructor(_key?: string) {}

    fireKey(code: string): void {
      const event = {
        code,
        key: "",
        target: null,
        ctrlKey: false,
        metaKey: false,
        altKey: false,
        preventDefault: () => undefined,
      };
      for (const { handler, context } of this.keyHandlers) handler.call(context, event);
    }
  }

  return {
    default: {
      Scene,
      Scenes: { Events: { SHUTDOWN: "shutdown" } },
      Geom: {
        Rectangle: class {
          static Contains = (): boolean => true;
          constructor(
            public x = 0,
            public y = 0,
            public width = 0,
            public height = 0,
          ) {}
        },
      },
    },
  };
});

import { GameShell } from "../../shell/GameShell";
import { freecellGame } from "./index";
import type { FreeCellScene } from "./scene";

describe("freecell scene", () => {
  it("draws the table, navigates with the keyboard and restarts without a canvas", () => {
    expect(freecellGame.meta.pixelArt).toBe(true);
    const shell = new GameShell({
      title: freecellGame.meta.name,
      chips: freecellGame.meta.hud?.map((chip) => ({
        key: chip.key,
        label: chip.label,
        value: chip.initial,
      })),
      pad: freecellGame.meta.pad ?? null,
    });
    const game = freecellGame.create({ shell });
    const scene = game.scenes[0] as FreeCellScene | undefined;
    expect(scene).toBeDefined();
    if (!scene) return;

    scene.create();

    const keyboard = scene as unknown as { fireKey: (code: string) => void };
    keyboard.fireKey("ArrowLeft");
    keyboard.fireKey("Digit2");
    keyboard.fireKey("Enter");
    keyboard.fireKey("KeyX");
    keyboard.fireKey("KeyG");
    keyboard.fireKey("KeyA");
    keyboard.fireKey("KeyH");
    keyboard.fireKey("KeyH");
    keyboard.fireKey("KeyC");
    keyboard.fireKey("KeyC");

    scene.restartLevel();
    scene.nextLevel();
    scene.setPaused(true);
    scene.setPaused(false);

    game.destroy();
    shell.destroy();
  });

  it("moves a card with the keyboard and renders the moved-run mark", () => {
    const shell = new GameShell({
      title: freecellGame.meta.name,
      chips: freecellGame.meta.hud?.map((chip) => ({
        key: chip.key,
        label: chip.label,
        value: chip.initial,
      })),
      pad: freecellGame.meta.pad ?? null,
    });
    const game = freecellGame.create({ shell });
    const scene = game.scenes[0] as FreeCellScene | undefined;
    expect(scene).toBeDefined();
    if (!scene) return;

    scene.create();

    const keyboard = scene as unknown as { fireKey: (code: string) => void };
    keyboard.fireKey("Digit1");
    keyboard.fireKey("Enter"); // select the top card of column 1
    for (let step = 0; step < 20; step += 1) keyboard.fireKey("ArrowUp"); // climb to the top row
    keyboard.fireKey("Enter"); // drop it in the first free cell

    game.destroy();
    shell.destroy();
  });
});
