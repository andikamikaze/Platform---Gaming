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

  class Container {
    private readonly children: unknown[] = [];
    constructor(_x?: number, _y?: number, children?: unknown[]) {
      if (Array.isArray(children)) this.children.push(...children);
    }
    add(child: unknown | unknown[]): this {
      if (Array.isArray(child)) this.children.push(...child);
      else this.children.push(child);
      return this;
    }
    setPosition(): this {
      return this;
    }
    setVisible(): this {
      return this;
    }
  }

  class Text {
    x = 0;
    y = 0;
    width = 80;
    height = 14;
    setOrigin(): this {
      return this;
    }
    setPosition(x: number, y: number): this {
      this.x = x;
      this.y = y;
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

  class Zone {
    setOrigin(): this {
      return this;
    }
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
      container: (x?: number, y?: number, children?: unknown[]) => new Container(x, y, children),
      text: () => new Text(),
      zone: () => new Zone(),
      tileSprite: () => new TileSprite(),
    };
    textures = { exists: () => true, createCanvas: () => null };
    tweens = { add: () => ({ stop: () => undefined }) };
    time = { delayedCall: () => ({ remove: () => undefined }) };
    scale = { width: 900, height: 640, on: () => undefined, off: () => undefined };
    input = {
      mouse: { disableContextMenu: () => undefined },
      keyboard: {
        on: (event: string, handler: (payload: unknown) => void, context?: unknown) => {
          (keyboardListeners[event] ??= []).push((payload) => handler.call(context, payload));
        },
        off: () => undefined,
        fire: (event: string, payload: unknown) => {
          for (const handler of keyboardListeners[event] ?? []) handler(payload);
        },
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
    },
  };
});

import { GameShell } from "../../shell/GameShell";
import { guessWhoGame } from "./index";
import type { GuessWhoScene } from "./scene";

interface KeyboardStub {
  fire: (event: string, payload: unknown) => void;
}

describe("guess who scene", () => {
  it("creates, renders, takes guesses and restarts without a canvas", () => {
    expect(guessWhoGame.meta.pixelArt).toBe(true);
    const shell = new GameShell({
      title: guessWhoGame.meta.name,
      chips: guessWhoGame.meta.hud?.map((chip) => ({
        key: chip.key,
        label: chip.label,
        value: chip.initial,
      })),
      pad: guessWhoGame.meta.pad ?? null,
    });
    const game = guessWhoGame.create({ shell });
    const scene = game.scenes[0] as GuessWhoScene | undefined;
    expect(scene).toBeDefined();
    if (!scene) return;

    scene.create();
    scene.update();

    const keyboard = scene.input.keyboard as unknown as KeyboardStub;
    const press = (key: string, code: string): void => {
      keyboard.fire("keydown", {
        key,
        code,
        ctrlKey: false,
        metaKey: false,
        altKey: false,
        target: null,
        preventDefault: () => undefined,
      });
    };

    press("1", "Digit1");
    press("m", "KeyM");
    press("ArrowRight", "ArrowRight");

    scene.revealAllClues();
    scene.markAnswer();
    scene.restoreLife();
    scene.restartLevel();
    scene.nextLevel();
    scene.solveLevel();
    scene.restartLevel();

    scene.setPaused(true);
    scene.setPaused(false);
    scene.update();

    game.destroy();
    shell.destroy();
  });
});
