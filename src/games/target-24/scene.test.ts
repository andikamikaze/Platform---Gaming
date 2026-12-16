// @vitest-environment happy-dom
import { describe, expect, it, vi } from "vitest";

// happy-dom has no canvas, so Phaser is replaced by tiny drawing stubs. This
// exercises the pixel-kit scene's create/layout/render/input/cheat paths.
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
    content = "";
    fontSize = 12;
    wrapWidth = 0;
    height = 12;
    width = 0;
    sync(): void {
      const rawWidth = Math.max(1, this.content.length) * this.fontSize * 0.55;
      const lines = this.wrapWidth > 0 ? Math.max(1, Math.ceil(rawWidth / this.wrapWidth)) : 1;
      this.width = Math.min(rawWidth, this.wrapWidth || rawWidth);
      this.height = lines * this.fontSize;
    }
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
      this.content = value;
      this.sync();
      return this;
    }
    setColor(): this {
      return this;
    }
    setFontSize(value: number): this {
      this.fontSize = value;
      this.sync();
      return this;
    }
    setWordWrapWidth(value: number): this {
      this.wrapWidth = value;
      this.sync();
      return this;
    }
    setVisible(): this {
      return this;
    }
  }

  class Zone {
    input = { enabled: true };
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
    setSize(): this {
      return this;
    }
  }

  class Scene {
    add = {
      graphics: () => new Graphics(),
      text: (_x: number, _y: number, content: string, style?: { fontSize?: string }) => {
        const text = new Text();
        text.content = content ?? "";
        text.fontSize = Number.parseInt(style?.fontSize ?? "12", 10) || 12;
        text.sync();
        return text;
      },
      zone: () => new Zone(),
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
    scale = { width: 768, height: 640, on: () => undefined, off: () => undefined };
    input = {
      keyboard: {
        on: (event: string, handler: (payload: unknown) => void) => {
          if (event === "keydown") keyHandlers.push(handler);
        },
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
    },
  };
});

import { GameShell } from "../../shell/GameShell";
import { target24Game } from "./index";
import type { Target24Scene } from "./scene";
import type { Target24Session } from "./session";

describe("target-24 scene", () => {
  it("creates, merges with keys, undoes, hints and cheats without a canvas", () => {
    expect(target24Game.meta.pixelArt).toBe(true);
    const shell = new GameShell({
      title: target24Game.meta.name,
      chips: target24Game.meta.hud?.map((chip) => ({
        key: chip.key,
        label: chip.label,
        value: chip.initial,
      })),
      pad: target24Game.meta.pad ?? null,
    });
    const game = target24Game.create({ shell });
    const scene = game.scenes[0] as Target24Scene | undefined;
    expect(scene).toBeDefined();
    if (!scene) return;
    const session = (scene as unknown as { session: Target24Session }).session;

    scene.create();
    scene.update(0, 16);
    expect(session.tiles).toHaveLength(4);

    const keyboard = scene.input.keyboard as unknown as { press(key: string): void };
    keyboard.press("1");
    expect(session.selectedTile).toBe(0);
    keyboard.press("+");
    expect(session.selectedOp).toBe("+");
    keyboard.press("2");
    expect(session.tiles).toHaveLength(3);

    keyboard.press("u");
    expect(session.tiles).toHaveLength(4);

    scene.doHint();
    keyboard.press("1");
    expect(session.selectedTile).toBe(0);
    scene.update(0, 1000);

    scene.resetTimerCheat();
    scene.gotoLevelCheat(2);
    expect(session.levelIndex).toBe(2);
    scene.levelUpCheat();
    expect(session.levelIndex).toBe(3);
    scene.revealCheat();
    scene.solveCheat();
    expect(session.status).toBe("cleared");
    scene.nextLevel();
    expect(session.tiles).toHaveLength(4);
    scene.retryLevel();
    scene.restartRun();

    keyboard.press("h");
    expect(shell.isDialogOpen("help")).toBe(true);
    keyboard.press("h");
    expect(shell.isDialogOpen("help")).toBe(false);
    keyboard.press("c");
    expect(shell.isDialogOpen("cheats")).toBe(true);
    keyboard.press("c");
    expect(shell.isDialogOpen("cheats")).toBe(false);

    scene.setPaused(true);
    scene.setPaused(false);
    scene.update(0, 16);

    game.destroy();
    shell.destroy();
  });
});
