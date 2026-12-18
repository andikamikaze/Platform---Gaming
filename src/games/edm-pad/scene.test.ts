// @vitest-environment happy-dom
import { describe, expect, it, vi } from "vitest";

// happy-dom has no canvas, so Phaser is replaced by tiny drawing stubs. This
// exercises the scene's create/layout/render/input code paths.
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

  class Rectangle {
    x = 0;
    y = 0;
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
    setOrigin(): this {
      return this;
    }
    setPosition(x: number, y: number): this {
      this.x = x;
      this.y = y;
      return this;
    }
    setSize(): this {
      return this;
    }
    setScale(): this {
      return this;
    }
    setFillStyle(): this {
      return this;
    }
    setStrokeStyle(): this {
      return this;
    }
    setVisible(): this {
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
    setPadding(): this {
      return this;
    }
    setAlpha(): this {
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
    setPosition(): this {
      return this;
    }
  }

  class TileSprite {
    setOrigin(): this {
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
      rectangle: () => new Rectangle(),
      text: () => new Text(),
      container: () => new Container(),
      tileSprite: () => new TileSprite(),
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
    time = { now: 0, delayedCall: () => ({ remove: () => undefined }) };
    scale = { width: 900, height: 640, on: () => undefined, off: () => undefined };
    input = {
      keyboard: { on: () => undefined, off: () => undefined },
    };
    cameras = { main: { setBackgroundColor: () => undefined } };
    events = { once: () => undefined };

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
import { edmPadGame } from "./index";
import type { EdmPadScene } from "./scene";

function createShell(): GameShell {
  return new GameShell({
    title: edmPadGame.meta.name,
    chips: edmPadGame.meta.hud?.map((chip) => ({
      key: chip.key,
      label: chip.label,
      value: chip.initial,
    })),
    pad: edmPadGame.meta.pad ?? null,
  });
}

describe("edm-pad scene", () => {
  it("creates, lays out, switches modes and restarts without a canvas", () => {
    const shell = createShell();
    const game = edmPadGame.create({ shell });
    const scene = game.scenes[0] as EdmPadScene | undefined;
    expect(scene).toBeDefined();
    if (!scene) return;

    scene.create();
    scene.update(0, 16);

    scene.setMode("loop");
    scene.update(0, 16);
    scene.setMode("free");
    scene.setMode("battle");

    expect(scene.toggleCheat("reveal")).toBe(true);
    expect(scene.cheatEnabled("reveal")).toBe(true);

    scene.hint();
    scene.restart();
    scene.newGame();
    scene.setPaused(true);
    scene.setPaused(false);
    scene.update(0, 16);

    game.destroy();
    shell.destroy();
  });
});
