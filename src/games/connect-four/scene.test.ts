// @vitest-environment happy-dom
import { describe, expect, it, vi } from "vitest";

// happy-dom has no canvas, so Phaser is replaced by tiny drawing stubs. This
// exercises the scene's create/draw/drop/undo code paths without booting Phaser.
vi.mock("phaser", () => {
  class Stub {
    x = 0;
    y = 0;
    setDepth(): this {
      return this;
    }
    setOrigin(): this {
      return this;
    }
    setPosition(x = 0, y = 0): this {
      this.x = x;
      this.y = y;
      return this;
    }
    setSize(): this {
      return this;
    }
    setText(): this {
      return this;
    }
    setStroke(): this {
      return this;
    }
    setVisible(): this {
      return this;
    }
    setAlpha(): this {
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
    lineStyle(): this {
      return this;
    }
  }

  class Container extends Stub {
    private children: Stub[];
    constructor(_x = 0, _y = 0, children: Stub[] = []) {
      super();
      this.children = children;
    }
    add(child: Stub): this {
      this.children.push(child);
      return this;
    }
    getAll(): Stub[] {
      return this.children;
    }
    removeAll(): this {
      this.children = [];
      return this;
    }
  }

  class Rectangle extends Stub {
    handlers = new Map<string, () => void>();
    setInteractive(): this {
      return this;
    }
    on(event: string, handler: () => void): this {
      this.handlers.set(event, handler);
      return this;
    }
  }

  class Keyboard {
    private readonly handlers = new Map<string, (event: unknown) => void>();
    on(event: string, handler: (event: unknown) => void, context?: unknown): void {
      this.handlers.set(event, (payload) => handler.call(context, payload));
    }
    off(): void {}
    fire(event: string, payload: unknown): void {
      this.handlers.get(event)?.(payload);
    }
  }

  class Scene {
    add = {
      graphics: () => new Stub(),
      rectangle: () => new Rectangle(),
      container: (x?: number, y?: number, children?: Stub[]) => new Container(x, y, children),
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
      add: (config: { onComplete?: () => void }) => {
        config.onComplete?.();
        return { stop: () => undefined };
      },
      killTweensOf: () => undefined,
    };
    time = { delayedCall: () => ({ remove: () => undefined }) };
    scale = { width: 900, height: 640, on: () => undefined, off: () => undefined };
    input = { keyboard: new Keyboard() };
    cameras = { main: { setBackgroundColor: () => undefined } };
    events = { once: () => undefined };
    scene = { pause: () => undefined, resume: () => undefined };

    constructor(_key?: string) {}
  }

  return {
    default: {
      Scene,
      Scenes: { Events: { SHUTDOWN: "shutdown" } },
      Math: {
        Clamp: (value: number, min: number, max: number) => Math.min(max, Math.max(min, value)),
        Easing: { Stepped: (t: number) => t },
      },
    },
  };
});

import { GameShell } from "../../shell/GameShell";
import { connectFourGame } from "./index";
import type { ConnectFourScene } from "./scene";

describe("connect-four scene", () => {
  it("creates, draws, drops, undoes and restarts without a canvas", () => {
    const shell = new GameShell({
      title: connectFourGame.meta.name,
      chips: connectFourGame.meta.hud?.map((chip) => ({
        key: chip.key,
        label: chip.label,
        value: chip.initial,
      })),
      pad: connectFourGame.meta.pad ?? null,
    });
    const game = connectFourGame.create({ shell });
    const scene = game.scenes[0] as ConnectFourScene | undefined;
    expect(scene).toBeDefined();
    if (!scene) return;

    scene.create();
    scene.update();

    const keyboard = scene.input.keyboard as unknown as {
      fire: (event: string, payload: unknown) => void;
    } | null;
    const press = (code: string, key: string): void => {
      keyboard?.fire("keydown", {
        code,
        key,
        target: null,
        ctrlKey: false,
        metaKey: false,
        altKey: false,
        preventDefault: () => undefined,
      });
    };

    press("ArrowRight", "ArrowRight");
    press("ArrowLeft", "ArrowLeft");
    // Level 1 is a one-move win in the centre column.
    press("Digit4", "4");
    expect(scene.session.over).toBe(true);

    scene.undoCheat();
    expect(scene.session.over).toBe(false);

    // Assist toggles redraw marks on the pixel board.
    scene.toggleThreatsCheat();
    scene.toggleThreatsCheat();
    scene.toggleHintCheat();
    scene.toggleHintCheat();
    scene.toggleWeakCheat();
    scene.toggleSkipCheat();
    scene.toggleDifficultyCheat();
    scene.update();

    scene.restartLevel();
    scene.nextLevel();
    scene.setPaused(true);
    scene.setPaused(false);
    scene.update();

    game.destroy();
    shell.destroy();
  });
});
