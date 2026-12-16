// @vitest-environment happy-dom
import { describe, expect, it, vi } from "vitest";

// happy-dom has no canvas, so Phaser is replaced by tiny drawing stubs. This
// exercises the scene's create/render/layout/input/dialog code paths.
vi.mock("phaser", () => {
  const keyHandlers: Array<(event: unknown) => void> = [];

  class Graphics {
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

  class Container {
    setPosition(): this {
      return this;
    }
    setVisible(): this {
      return this;
    }
  }

  class Text {
    height = 0;
    width = 0;
    setOrigin(): this {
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
    setVisible(): this {
      return this;
    }
  }

  class Rectangle {
    input = null;
    setInteractive(): this {
      return this;
    }
    on(): this {
      return this;
    }
    setSize(): this {
      return this;
    }
  }

  class TileSprite {
    setOrigin(): this {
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
      rectangle: () => new Rectangle(),
      tileSprite: () => new TileSprite(),
      container: () => new Container(),
    };
    textures = {
      exists: () => false,
      createCanvas: () => ({
        context: { fillStyle: "", fillRect: () => undefined },
        refresh: () => undefined,
      }),
    };
    scale = { width: 900, height: 640, on: () => undefined, off: () => undefined };
    input = {
      keyboard: {
        on: (event: string, handler: (payload: unknown) => void) => {
          if (event === "keydown") keyHandlers.push(handler);
        },
        addCapture: () => undefined,
        removeAllListeners: () => undefined,
        press: (key: string) => {
          for (const handler of keyHandlers) {
            handler({
              key,
              target: null,
              ctrlKey: false,
              metaKey: false,
              altKey: false,
              preventDefault: () => undefined,
            });
          }
        },
      },
    };
    cameras = { main: { setBackgroundColor: () => undefined } };
    events = { once: () => undefined };
    time = { delayedCall: () => ({ remove: () => undefined }) };
    scene = { pause: () => undefined, resume: () => undefined };

    constructor(_key?: string) {}
  }

  return {
    default: {
      Scene,
      Scenes: { Events: { SHUTDOWN: "shutdown" } },
      Geom: { Rectangle: class {} },
    },
  };
});

import { GameShell } from "../../shell/GameShell";
import { trueOrFalseGame } from "./index";
import type { TrueOrFalseScene } from "./scene";

describe("true-or-false scene", () => {
  it("creates, renders, answers, hints and restarts without a canvas", () => {
    expect(trueOrFalseGame.meta.pixelArt).toBe(true);
    const shell = new GameShell({
      title: trueOrFalseGame.meta.name,
      chips: trueOrFalseGame.meta.hud?.map((chip) => ({
        key: chip.key,
        label: chip.label,
        value: chip.initial,
      })),
      pad: trueOrFalseGame.meta.pad ?? null,
    });
    const game = trueOrFalseGame.create({ shell });
    const scene = game.scenes[0] as TrueOrFalseScene | undefined;
    expect(scene).toBeDefined();
    if (!scene) return;

    scene.create();
    scene.update();
    expect(scene.session.question).not.toBeNull();
    const startLevel = scene.session.levelIndex;

    const keyboard = scene.input.keyboard as unknown as { press(key: string): void };

    // T answers BENAR (true), Space advances the reveal, Hint works in ask.
    keyboard.press("t");
    expect(scene.session.picked).toBe(true);
    expect(scene.phase).toBe("reveal");
    keyboard.press(" ");
    expect(scene.phase).toBe("ask");
    expect(scene.hint()).toBe(true);

    // F answers SALAH (false), Enter advances the reveal.
    keyboard.press("f");
    expect(scene.session.picked).toBe(false);
    keyboard.press("Enter");
    expect(scene.phase).toBe("ask");

    expect(scene.toggleCheat("freeze")).toBe(true);
    expect(scene.toggleCheat("freeze")).toBe(false);
    expect(scene.skipQuestion()).toBe(true);

    scene.restartLevel();
    expect(scene.session.levelIndex).toBe(startLevel);
    scene.nextLevel();
    expect(scene.session.levelIndex).toBe(startLevel + 1);
    expect(scene.session.question).not.toBeNull();

    scene.setPaused(true);
    scene.setPaused(false);
    scene.update();

    game.destroy();
    shell.destroy();
  });
});
