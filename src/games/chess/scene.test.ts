// @vitest-environment happy-dom
import { describe, expect, it, vi } from "vitest";

// happy-dom has no canvas, so Phaser is replaced by tiny drawing stubs. This
// exercises the chess scene's create/render/input/restart code paths.
vi.mock("phaser", () => {
  class Stub {
    input: { hitArea: unknown } | null = null;
    setDepth(): this {
      return this;
    }
    setOrigin(): this {
      return this;
    }
    setPosition(): this {
      return this;
    }
    setSize(): this {
      return this;
    }
    setScale(): this {
      return this;
    }
    setAlpha(): this {
      return this;
    }
    setVisible(): this {
      return this;
    }
    setText(): this {
      return this;
    }
    setWordWrapWidth(): this {
      return this;
    }
    setInteractive(): this {
      return this;
    }
    on(): this {
      return this;
    }
    clear(): void {}
    fillStyle(): this {
      return this;
    }
    fillRect(): this {
      return this;
    }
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
    scale = { width: 960, height: 640, on: () => undefined, off: () => undefined };
    keyHandlers: Array<{ handler: (event: unknown) => void; context: unknown }> = [];
    input = {
      on: () => undefined,
      off: () => undefined,
      keyboard: {
        on: (_event: string, handler: (event: unknown) => void, context?: unknown) => {
          this.keyHandlers.push({ handler, context });
        },
        off: () => {
          this.keyHandlers = [];
        },
        removeAllListeners: () => {
          this.keyHandlers = [];
        },
      },
    };
    cameras = { main: { setBackgroundColor: () => undefined } };
    events = { once: () => undefined };
    tweens = { add: () => ({ stop: () => undefined }), killAll: () => undefined };
    time = { delayedCall: () => ({ remove: () => undefined }) };
    scene = { pause: () => undefined, resume: () => undefined };

    constructor(_key?: string) {}

    fireKey(code: string): void {
      const event = {
        code,
        target: null,
        ctrlKey: false,
        metaKey: false,
        altKey: false,
        preventDefault: () => undefined,
      };
      for (const { handler, context } of this.keyHandlers) handler.call(context, event);
    }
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
import { chessGame } from "./index";
import type { ChessScene } from "./scene";

describe("chess scene", () => {
  it("creates, draws, moves by keyboard and restarts without a canvas", () => {
    expect(chessGame.meta.pixelArt).toBe(true);
    const shell = new GameShell({
      title: chessGame.meta.name,
      chips: chessGame.meta.hud?.map((chip) => ({
        key: chip.key,
        label: chip.label,
        value: chip.initial,
      })),
      pad: chessGame.meta.pad ?? null,
    });
    const game = chessGame.create({ shell });
    const scene = game.scenes[0] as ChessScene | undefined;
    expect(scene).toBeDefined();
    if (!scene) return;

    scene.create();
    scene.update();
    expect(scene.session.state.b).toHaveLength(64);

    // Standard setup via bot mode, then e2-e4 with the cursor keys.
    scene.cycleMode();
    const keyboard = scene as unknown as { fireKey: (code: string) => void };
    keyboard.fireKey("Enter");
    keyboard.fireKey("ArrowUp");
    keyboard.fireKey("ArrowUp");
    keyboard.fireKey("Enter");
    scene.update();
    expect(scene.session.state.moves.length).toBeGreaterThan(0);

    scene.flipBoard();
    scene.requestHint();
    scene.toggleFreeze();
    scene.armCheat("remove");
    scene.undoCheat();
    scene.restartLevel();
    scene.nextLevel();
    scene.previousLevel();
    scene.cycleMode();
    scene.cycleElo();
    scene.setPaused(true);
    scene.setPaused(false);
    scene.update();

    game.destroy();
    shell.destroy();
  });
});
