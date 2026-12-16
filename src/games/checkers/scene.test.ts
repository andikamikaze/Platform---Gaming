// @vitest-environment happy-dom
import { describe, expect, it, vi } from "vitest";

// happy-dom has no canvas, so Phaser is replaced by tiny drawing stubs. This
// exercises the scene's create/render/input/marker code paths without booting
// Phaser itself.
vi.mock("phaser", () => {
  class GeomRectangle {
    width: number;
    height: number;
    constructor(_x = 0, _y = 0, width = 0, height = 0) {
      this.width = width;
      this.height = height;
    }
    setSize(width: number, height: number): this {
      this.width = width;
      this.height = height;
      return this;
    }
  }

  class Stub {
    x = 0;
    y = 0;
    width = 0;
    height = 0;
    visible = true;
    alpha = 1;
    text = "";
    input: { hitArea: GeomRectangle } | null = null;

    setDepth(): this {
      return this;
    }
    setOrigin(): this {
      return this;
    }
    setAlpha(): this {
      return this;
    }
    setScale(): this {
      return this;
    }
    setPosition(x = 0, y = 0): this {
      this.x = x;
      this.y = y;
      return this;
    }
    setSize(width = 0, height = 0): this {
      this.width = width;
      this.height = height;
      return this;
    }
    setText(value = ""): this {
      this.text = value;
      return this;
    }
    setVisible(value = true): this {
      this.visible = value;
      return this;
    }
    setInteractive(): this {
      this.input = { hitArea: new GeomRectangle(0, 0, 10, 10) };
      return this;
    }
    on(): this {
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

  interface TweenStub {
    onUpdate?: () => void;
    onComplete?: () => void;
  }

  class Scene {
    add = {
      graphics: () => new Stub(),
      rectangle: () => new Stub(),
      text: () => new Stub(),
      tileSprite: () => new Stub(),
    };
    textures = {
      exists: () => false,
      createCanvas: () => ({
        context: { fillStyle: "", fillRect: () => undefined },
        refresh: () => undefined,
      }),
    };
    tweens = {
      add: (config: TweenStub) => {
        config.onUpdate?.();
        config.onComplete?.();
        return { stop: () => undefined };
      },
      killAll: () => undefined,
    };
    time = { delayedCall: () => ({ remove: () => undefined }) };
    scale = { width: 900, height: 640, on: () => undefined, off: () => undefined };
    keyboardHandlers = new Map<string, { fn: (event: unknown) => void; ctx: unknown }>();
    input = {
      keyboard: {
        on: (event: string, fn: (event: unknown) => void, ctx: unknown) => {
          this.keyboardHandlers.set(event, { fn, ctx });
        },
        off: () => undefined,
        removeAllListeners: () => this.keyboardHandlers.clear(),
        fire: (event: string, payload: unknown) => {
          const entry = this.keyboardHandlers.get(event);
          if (entry) entry.fn.call(entry.ctx, payload);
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
      Geom: { Rectangle: GeomRectangle },
      Math: { Easing: { Stepped: (t: number) => t } },
    },
  };
});

import { GameShell } from "../../shell/GameShell";
import { movesFor } from "./logic";
import { checkersGame } from "./index";
import type { CheckersScene } from "./scene";

describe("checkers scene", () => {
  it("creates, renders, moves and restarts without a canvas", () => {
    const shell = new GameShell({
      title: checkersGame.meta.name,
      chips: checkersGame.meta.hud?.map((chip) => ({
        key: chip.key,
        label: chip.label,
        value: chip.initial,
      })),
      pad: checkersGame.meta.pad ?? null,
    });
    const game = checkersGame.create({ shell });
    const scene = game.scenes[0] as CheckersScene | undefined;
    expect(scene).toBeDefined();
    if (!scene) return;

    scene.create();
    scene.update();

    const keyboard = scene.input.keyboard as unknown as {
      fire: (event: string, payload: unknown) => void;
    } | null;
    const press = (code: string): void => {
      keyboard?.fire("keydown", {
        code,
        target: null,
        ctrlKey: false,
        metaKey: false,
        altKey: false,
        preventDefault: () => undefined,
      });
    };

    // Walk the keyboard cursor to the first legal move, select and place it.
    const first = movesFor(scene.session.state).list[0];
    expect(first).toBeDefined();
    if (first) {
      let row = 5;
      let col = 0;
      const goTo = (index: number): void => {
        const targetRow = index >> 3;
        const targetCol = index & 7;
        while (row > targetRow) {
          press("ArrowUp");
          row -= 1;
        }
        while (row < targetRow) {
          press("ArrowDown");
          row += 1;
        }
        while (col > targetCol) {
          press("ArrowLeft");
          col -= 1;
        }
        while (col < targetCol) {
          press("ArrowRight");
          col += 1;
        }
      };
      goTo(first.f);
      press("Enter");
      goTo(first.t);
      press("Enter");
      expect(scene.session.board[first.t]).not.toBeNull();
    }

    scene.requestHint();
    scene.undoCheat();
    scene.crownCheat();
    scene.toggleCheat("remove");
    scene.toggleCheat("remove");
    scene.toggleCheat("free");
    scene.toggleCheat("free");
    scene.cycleMode();
    scene.cycleMode();
    scene.cycleMode();
    scene.cycleElo();
    scene.restartLevel();
    scene.previousLevel();
    scene.nextLevel();
    scene.winCheat();
    scene.update();

    // Keyboard shortcuts route through the shell dialogs.
    press("KeyH");
    expect(shell.isDialogOpen("help")).toBe(true);
    press("KeyH");
    press("KeyC");
    expect(shell.isDialogOpen("cheats")).toBe(true);
    press("KeyC");

    // Shell buttons keep working alongside the scene.
    game.help?.();
    expect(shell.isDialogOpen("help")).toBe(true);
    shell.hideDialog("help");
    game.cheats?.();
    expect(shell.isDialogOpen("cheats")).toBe(true);
    shell.hideDialog("cheats");

    game.pause?.(true);
    game.pause?.(false);
    game.restart?.();
    scene.setPaused(true);
    scene.setPaused(false);

    game.destroy();
    shell.destroy();
  });
});
