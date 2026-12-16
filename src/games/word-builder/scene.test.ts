// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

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

  class Rectangle {
    constructor(
      public x = 0,
      public y = 0,
      public width = 0,
      public height = 0,
    ) {}
    setTo(x: number, y: number, width: number, height: number): this {
      this.x = x;
      this.y = y;
      this.width = width;
      this.height = height;
      return this;
    }
    setSize(width: number, height: number): this {
      this.width = width;
      this.height = height;
      return this;
    }
    static Contains(): boolean {
      return true;
    }
  }

  class Container {
    input: { hitArea: Rectangle } | null = null;
    setPosition(): this {
      return this;
    }
    setVisible(): this {
      return this;
    }
    setAlpha(): this {
      return this;
    }
    destroy(): this {
      return this;
    }
    on(): this {
      return this;
    }
    setInteractive(hitArea: Rectangle): this {
      this.input = { hitArea };
      return this;
    }
  }

  class Text {
    width = 6;
    height = 12;
    setOrigin(): this {
      return this;
    }
    setPosition(): this {
      return this;
    }
    setY(): this {
      return this;
    }
    setText(value: string): this {
      this.width = Math.max(6, String(value).length * 7);
      return this;
    }
    setColor(): this {
      return this;
    }
    setFontSize(size: number): this {
      this.height = size;
      return this;
    }
    setWordWrapWidth(): this {
      return this;
    }
    setVisible(): this {
      return this;
    }
    destroy(): this {
      return this;
    }
    constructor(_x = 0, _y = 0, content = "") {
      this.setText(content);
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
      text: (x: number, y: number, content: string) => new Text(x, y, content),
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
      mouse: { disableContextMenu: () => undefined },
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
      Geom: { Rectangle },
    },
  };
});

import { GameShell } from "../../shell/GameShell";
import { wordBuilderGame } from "./index";
import type { WordBuilderScene } from "./scene";

function memoryStorage() {
  const data = new Map<string, string>();
  return {
    get length() {
      return data.size;
    },
    clear: () => data.clear(),
    getItem: (key: string) => data.get(key) ?? null,
    key: (index: number) => [...data.keys()][index] ?? null,
    removeItem: (key: string) => {
      data.delete(key);
    },
    setItem: (key: string, value: string) => {
      data.set(key, value);
    },
  };
}

describe("word-builder scene", () => {
  beforeEach(() => {
    vi.stubGlobal("localStorage", memoryStorage());
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("creates, renders, types, submits, cheats and restarts without a canvas", () => {
    expect(wordBuilderGame.meta.pixelArt).toBe(true);
    const shell = new GameShell({
      title: wordBuilderGame.meta.name,
      chips: wordBuilderGame.meta.hud?.map((chip) => ({
        key: chip.key,
        label: chip.label,
        value: chip.initial,
      })),
      pad: wordBuilderGame.meta.pad ?? null,
    });
    const game = wordBuilderGame.create({ shell });
    const scene = game.scenes[0] as WordBuilderScene | undefined;
    expect(scene).toBeDefined();
    if (!scene) return;

    scene.create();
    scene.update(0, 16);

    const keyboard = scene.input.keyboard as unknown as { press(key: string): void };
    // Enter on the intro dialog begins the level.
    keyboard.press("Enter");

    // Type GARDEN from the level 1 rack, then submit it.
    for (const letter of "GARDEN") keyboard.press(letter);
    keyboard.press("Enter");

    // Tile shortcut, delete, shuffle and the captured P letter path.
    keyboard.press("1");
    keyboard.press("Backspace");
    keyboard.press(" ");
    window.dispatchEvent(new window.KeyboardEvent("keydown", { key: "p", code: "KeyP", bubbles: true }));
    scene.update(0, 16);

    scene.openHelp();
    keyboard.press("Enter");
    scene.openCheats();
    keyboard.press("Enter");

    const session = (
      scene as unknown as {
        session: {
          phase: string;
          words: string[];
          cheatWin: () => boolean;
        };
      }
    ).session;
    expect(session.words).toContain("GARDEN");
    expect(session.cheatWin()).toBe(true);
    expect(session.phase).toBe("over");

    scene.setPaused(true);
    scene.setPaused(false);
    scene.update(0, 16);
    scene.restartLevel();
    scene.nextLevel();
    scene.showIntro();

    game.destroy();
    shell.destroy();
  });
});
