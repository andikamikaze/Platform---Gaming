// @vitest-environment happy-dom
import { describe, expect, it, vi } from "vitest";

// happy-dom has no canvas, so Phaser is replaced by tiny drawing stubs. This
// exercises the scene's create/render/layout/keypad/clock code paths.
vi.mock("phaser", () => {
  class GeomRectangle {
    width: number;
    height: number;
    constructor(width = 0, height = 0) {
      this.width = width;
      this.height = height;
    }
    setSize(width: number, height: number): this {
      this.width = width;
      this.height = height;
      return this;
    }
  }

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
    input = { enabled: true, hitArea: new GeomRectangle() };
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
    setVisible(): this {
      return this;
    }
  }

  class Text {
    width = 0;
    height = 0;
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
    setWordWrapWidth(): this {
      return this;
    }
    setScale(): this {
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
    time = { delayedCall: () => ({ remove: () => undefined }) };
    scale = { width: 900, height: 640, on: () => undefined, off: () => undefined };
    input = {
      on: () => undefined,
      off: () => undefined,
      keyboard: {
        on: () => undefined,
        off: () => undefined,
        addCapture: () => undefined,
        removeAllListeners: () => undefined,
      },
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
      Geom: { Rectangle: GeomRectangle },
    },
  };
});

import { GameShell } from "../../shell/GameShell";
import { mathChallengeGame } from "./index";
import type { MathChallengeScene } from "./scene";

describe("math-challenge scene", () => {
  it("creates, renders, answers by cheat and restarts without a canvas", () => {
    expect(mathChallengeGame.meta.pixelArt).toBe(true);
    const shell = new GameShell({
      title: mathChallengeGame.meta.name,
      chips: mathChallengeGame.meta.hud?.map((chip) => ({
        key: chip.key,
        label: chip.label,
        value: chip.initial,
      })),
      pad: mathChallengeGame.meta.pad ?? null,
    });
    const game = mathChallengeGame.create({ shell });
    const scene = game.scenes[0] as MathChallengeScene | undefined;
    expect(scene).toBeDefined();
    if (!scene) return;

    scene.create();
    scene.update();

    scene.hint();
    scene.update();
    scene.addTimeCheat();
    scene.solveCheat();
    scene.update();

    scene.restartLevel();
    scene.update();
    scene.setPaused(true);
    scene.setPaused(false);
    scene.nextLevel();
    scene.update();

    game.destroy();
    shell.destroy();
  });
});
