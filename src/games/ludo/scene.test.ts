// @vitest-environment happy-dom
import { describe, expect, it, vi } from "vitest";

// happy-dom has no canvas, so Phaser is replaced by tiny drawing stubs. This
// exercises the ludo scene's create/layout/render/input/restart code paths.
vi.mock("phaser", () => {
  class Stub {
    input: { hitArea: unknown } | null = null;
    children: Stub[] = [];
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
    setAlpha(): this {
      return this;
    }
    setVisible(): this {
      return this;
    }
    setColor(): this {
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
    add(child: Stub): this {
      this.children.push(child);
      return this;
    }
    removeAll(): this {
      this.children = [];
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
      container: () => new Stub(),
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

    fireKey(code: string, key = ""): void {
      const event = {
        code,
        key,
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
      Geom: {
        Circle: class {
          static Contains = (): boolean => true;
        },
        Rectangle: class {},
      },
    },
  };
});

import { GameShell } from "../../shell/GameShell";
import { ludoGame } from "./index";
import type { LudoScene } from "./scene";

describe("ludo scene", () => {
  it("draws the board and plays a forced roll without a canvas", () => {
    expect(ludoGame.meta.pixelArt).toBe(true);
    const shell = new GameShell({
      title: ludoGame.meta.name,
      chips: ludoGame.meta.hud?.map((chip) => ({
        key: chip.key,
        label: chip.label,
        value: chip.initial,
      })),
      pad: ludoGame.meta.pad ?? null,
    });
    const game = ludoGame.create({ shell });
    const scene = game.scenes[0] as LudoScene | undefined;
    expect(scene).toBeDefined();
    if (!scene) return;

    scene.create();
    scene.update();
    expect(scene.session.state.pawns).toHaveLength(4);

    // Force a six, then roll and pick a pawn with the keyboard.
    scene.armDice(6);
    const keyboard = scene as unknown as { fireKey: (code: string, key?: string) => void };
    keyboard.fireKey("Space");
    keyboard.fireKey("ArrowRight");
    keyboard.fireKey("Digit1", "1");
    scene.update();

    scene.toggleShield();
    scene.releaseAll();
    scene.warpHome();
    scene.banishFoes();
    scene.winInstantly();
    scene.restartLevel();
    scene.nextLevel();
    scene.setPaused(true);
    scene.setPaused(false);
    scene.update();

    game.destroy();
    shell.destroy();
  });
});
