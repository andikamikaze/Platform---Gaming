// @vitest-environment happy-dom
import { describe, expect, it, vi } from "vitest";

// happy-dom has no canvas, so Phaser is replaced by tiny drawing stubs. This
// exercises the scene's create/render/input/dialog code paths.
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
    setAlpha(): this {
      return this;
    }
  }

  class Text {
    height = 0;
    setOrigin(): this {
      return this;
    }
    setPosition(): this {
      return this;
    }
    setY(): this {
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
      on: () => undefined,
      off: () => undefined,
      keyboard: {
        on: (event: string, handler: (payload: unknown) => void) => {
          if (event === "keydown") keyHandlers.push(handler);
        },
        off: () => undefined,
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
    tweens = { add: () => ({ stop: () => undefined }) };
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
import { geographyQuizGame } from "./index";
import type { GeographyQuizScene } from "./scene";

describe("geography-quiz scene", () => {
  it("creates, renders, answers, cheats and restarts without a canvas", () => {
    expect(geographyQuizGame.meta.pixelArt).toBe(true);
    const shell = new GameShell({
      title: geographyQuizGame.meta.name,
      chips: geographyQuizGame.meta.hud?.map((chip) => ({
        key: chip.key,
        label: chip.label,
        value: chip.initial,
      })),
      pad: geographyQuizGame.meta.pad ?? null,
    });
    const game = geographyQuizGame.create({ shell });
    const scene = game.scenes[0] as GeographyQuizScene | undefined;
    expect(scene).toBeDefined();
    if (!scene) return;

    scene.create();
    scene.update();
    expect(scene.session.question).not.toBeNull();

    // Answer with the 1 key, then advance the reveal with Space.
    const keyboard = scene.input.keyboard as unknown as { press(key: string): void };
    keyboard.press("1");
    expect(scene.session.picked).not.toBeNull();
    keyboard.press(" ");

    scene.hint();
    scene.runCheat("time");
    scene.runCheat("correct");
    scene.runCheat("skip");
    scene.session.next();
    scene.runCheat("pass");
    scene.restartLevel();
    scene.nextLevel();
    scene.setPaused(true);
    scene.setPaused(false);
    scene.update();

    game.destroy();
    shell.destroy();
  });
});
