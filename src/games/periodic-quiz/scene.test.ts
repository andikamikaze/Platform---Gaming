// @vitest-environment happy-dom
import { describe, expect, it, vi } from "vitest";

// happy-dom has no canvas, so Phaser is replaced by tiny drawing stubs. This
// exercises the scene's create/render/layout/table/clock/dialog code paths.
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
  }

  class Text {
    setOrigin(): this {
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

  class Container {
    visible = true;
    setVisible(visible: boolean): this {
      this.visible = visible;
      return this;
    }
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
    tweens = { add: () => ({ stop: () => undefined }) };
    time = { delayedCall: () => ({ remove: () => undefined }) };
    scale = { width: 900, height: 640, on: () => undefined, off: () => undefined };
    input = {
      keyboard: {
        on: () => undefined,
        addCapture: () => undefined,
        removeAllListeners: () => undefined,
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
      Geom: { Rectangle: GeomRectangle },
    },
  };
});

import { GameShell } from "../../shell/GameShell";
import { periodicQuizGame } from "./index";
import type { PeriodicQuizScene } from "./scene";

describe("periodic-quiz scene", () => {
  it("creates, renders, answers, cheats and restarts without a canvas", () => {
    expect(periodicQuizGame.meta.pixelArt).toBe(true);
    const shell = new GameShell({
      title: periodicQuizGame.meta.name,
      chips: periodicQuizGame.meta.hud?.map((chip) => ({
        key: chip.key,
        label: chip.label,
        value: chip.initial,
      })),
      pad: periodicQuizGame.meta.pad ?? null,
    });
    const game = periodicQuizGame.create({ shell });
    const scene = game.scenes[0] as PeriodicQuizScene | undefined;
    expect(scene).toBeDefined();
    if (!scene) return;

    scene.create();
    scene.update();

    scene.hint();
    scene.runCheat("fifty");
    scene.update();

    const question = scene.session.question;
    if (question) {
      scene.session.answer(question.kind === "find" ? question.answer : 0);
      scene.update();
    }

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
