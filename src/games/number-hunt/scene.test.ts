// @vitest-environment happy-dom
import { describe, expect, it, vi } from "vitest";

// happy-dom has no canvas, so Phaser is replaced by tiny drawing stubs. This
// exercises the scene's create/render/input/dialog code paths.
vi.mock("phaser", () => {
  const keyboardListeners: Record<string, Array<(payload: unknown) => void>> = {};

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
  }

  class Text {
    x = 0;
    y = 0;
    width = 12;
    height = 12;
    scale = 1;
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
    setX(): this {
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
    setShadow(): this {
      return this;
    }
    setAlpha(): this {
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
    setDepth(): this {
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
    textures = { exists: () => true, createCanvas: () => null };
    tweens = { add: () => ({ stop: () => undefined }), killAll: () => undefined };
    time = { delayedCall: () => ({ remove: () => undefined }) };
    scale = { width: 900, height: 640, on: () => undefined, off: () => undefined };
    input = {
      on: () => undefined,
      off: () => undefined,
      keyboard: {
        on: (event: string, handler: (payload: unknown) => void) => {
          (keyboardListeners[event] ??= []).push(handler);
        },
        off: () => undefined,
        removeAllListeners: () => undefined,
        fire: (event: string, payload: unknown) => {
          for (const handler of keyboardListeners[event] ?? []) handler(payload);
        },
      },
    };
    cameras = { main: { setBackgroundColor: () => undefined, shake: () => undefined } };
    events = { once: () => undefined };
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
import { numberHuntGame } from "./index";
import type { NumberHuntScene } from "./scene";

interface KeyboardStub {
  fire: (event: string, payload: unknown) => void;
}

describe("number hunt scene", () => {
  it("creates, renders, takes keypad input and restarts without a canvas", () => {
    const shell = new GameShell({
      title: numberHuntGame.meta.name,
      chips: numberHuntGame.meta.hud?.map((chip) => ({
        key: chip.key,
        label: chip.label,
        value: chip.initial,
      })),
      pad: numberHuntGame.meta.pad ?? null,
    });
    const game = numberHuntGame.create({ shell });
    const scene = game.scenes[0] as NumberHuntScene | undefined;
    expect(scene).toBeDefined();
    expect(numberHuntGame.meta.pixelArt).toBe(true);
    if (!scene) return;

    scene.create();
    scene.update();

    const keyboard = scene.input.keyboard as unknown as KeyboardStub;
    const press = (key: string): void => {
      keyboard.fire("keydown", {
        key,
        ctrlKey: false,
        metaKey: false,
        altKey: false,
        target: null,
        preventDefault: () => undefined,
      });
    };
    press("5");
    press("0");
    press("Enter");

    scene.toggleRevealCheat();
    scene.toggleQuickNarrowCheat();
    scene.hintCheat();
    scene.refillTriesCheat();
    scene.restartLevel();
    scene.nextLevel();
    scene.setPaused(true);
    scene.setPaused(false);
    scene.update();

    game.destroy();
    shell.destroy();
  });
});
