// @vitest-environment happy-dom
import { describe, expect, it, vi } from "vitest";

// happy-dom has no canvas, so Phaser is replaced by tiny drawing stubs. This
// exercises the scene's create/layout/render/answer/restart code paths.
vi.mock("phaser", () => {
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
    destroy(): void {}
  }

  class Text {
    setOrigin(): this {
      return this;
    }
    setPosition(): this {
      return this;
    }
    setText(): this {
      return this;
    }
    setFontSize(): this {
      return this;
    }
    setColor(): this {
      return this;
    }
    setAlpha(): this {
      return this;
    }
    setVisible(): this {
      return this;
    }
    setWordWrapWidth(): this {
      return this;
    }
    destroy(): void {}
  }

  class Rectangle {
    setInteractive(): this {
      return this;
    }
    disableInteractive(): this {
      return this;
    }
    on(): this {
      return this;
    }
    destroy(): void {}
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
    destroy(): void {}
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
    scale = { width: 900, height: 640, on: () => undefined, off: () => undefined };
    input = { keyboard: { on: () => undefined, off: () => undefined } };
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
import { numberLearningGame } from "./index";
import type { NumberLearningScene } from "./scene";

describe("number-learning scene", () => {
  it("creates, renders every question kind and restarts without a canvas", () => {
    expect(numberLearningGame.meta.pixelArt).toBe(true);
    const shell = new GameShell({
      title: numberLearningGame.meta.name,
      chips: numberLearningGame.meta.hud?.map((chip) => ({
        key: chip.key,
        label: chip.label,
        value: chip.initial,
      })),
      pad: numberLearningGame.meta.pad ?? null,
    });
    const game = numberLearningGame.create({ shell });
    shell.hideDialog("help");
    const scene = game.scenes[0] as NumberLearningScene | undefined;
    expect(scene).toBeDefined();
    if (!scene) return;

    scene.create();
    scene.update(0, 16);

    // Level 1 mixes every question kind (count, word, spell, group, missing,
    // compare, add, money and the written keypad), so solving through the
    // level renders all of them.
    for (let index = 0; index < 12; index += 1) {
      scene.solveCheat();
      scene.update(0, 2000);
    }
    scene.update(0, 2000);
    shell.hideDialog("result");

    scene.nextLevel();
    scene.restartLevel();
    scene.hint();
    scene.toggleReveal();
    scene.toggleLives();
    scene.toggleAuto();
    scene.clearCheats();
    scene.setPaused(true);
    scene.setPaused(false);
    scene.update(0, 16);

    game.destroy();
    shell.destroy();
  });
});
