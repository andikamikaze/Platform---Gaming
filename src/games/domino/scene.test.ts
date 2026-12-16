// @vitest-environment happy-dom
import { describe, expect, it, vi } from "vitest";

// happy-dom has no canvas, so Phaser is replaced by tiny drawing stubs. This
// exercises the domino scene's create/layout/render/input/restart code paths.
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
      zone: () => new Stub(),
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
    scale = { width: 900, height: 640, on: () => undefined, off: () => undefined };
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
    tweens = {
      add: () => ({ stop: () => undefined }),
      killAll: () => undefined,
      killTweensOf: () => undefined,
    };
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
import { dominoGame } from "./index";
import type { DominoScene } from "./scene";

describe("domino scene", () => {
  it("draws the table, plays a tile from the keyboard and restarts without a canvas", () => {
    expect(dominoGame.meta.pixelArt).toBe(true);
    const shell = new GameShell({
      title: dominoGame.meta.name,
      chips: dominoGame.meta.hud?.map((chip) => ({
        key: chip.key,
        label: chip.label,
        value: chip.initial,
      })),
      pad: dominoGame.meta.pad ?? null,
    });
    const game = dominoGame.create({ shell });
    const scene = game.scenes[0] as DominoScene | undefined;
    expect(scene).toBeDefined();
    if (!scene) return;

    scene.create();
    scene.update();
    expect(scene.session.state.hands).toHaveLength(2);

    const keyboard = scene as unknown as { fireKey: (code: string, key?: string) => void };
    keyboard.fireKey("ArrowRight");
    keyboard.fireKey("ArrowLeft");
    keyboard.fireKey("KeyI");
    keyboard.fireKey("Escape");
    keyboard.fireKey("KeyD");
    keyboard.fireKey("KeyK");

    // Make sure it is the human's turn, then select and play a tile.
    scene.skipBotCheat();
    keyboard.fireKey("ArrowRight");
    keyboard.fireKey("Enter");
    expect(scene.session.state.chain.length).toBeGreaterThan(0);

    scene.toggleRevealCheat();
    scene.togglePeekCheat();
    scene.toggleHintCheat();
    scene.winRoundCheat();
    scene.restartLevel();
    scene.nextLevel();

    // Pass-and-play hands the device over through the shell shield.
    scene.session.startFreePlay("draw", true);
    scene.update();
    expect(shell.isPassDeviceOpen()).toBe(true);
    shell.hidePassDevice();
    scene.session.confirmHandoff();
    scene.update();

    scene.setPaused(true);
    scene.setPaused(false);
    scene.update();

    game.destroy();
    shell.destroy();
  });
});
