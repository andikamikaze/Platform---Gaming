// @vitest-environment happy-dom
import { describe, expect, it, vi } from "vitest";

// happy-dom has no canvas, so Phaser is replaced by tiny drawing stubs. This
// exercises the scene's create/layout/slide/hint code paths without a renderer.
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
    setColor(): this {
      return this;
    }
    setFontSize(): this {
      return this;
    }
    setVisible(): this {
      return this;
    }
    setAlpha(): this {
      return this;
    }
    setScale(): this {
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
    removeAll(): this {
      this.children = [];
      return this;
    }
  }

  class Rectangle extends Stub {
    input = null;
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
    removeAllListeners(): void {
      this.handlers.clear();
    }
    fire(event: string, payload?: unknown): void {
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
      Geom: { Rectangle: class {} },
    },
  };
});

import { GameShell } from "../../shell/GameShell";
import { slidingPuzzleGame } from "./index";
import type { SlidingPuzzleScene } from "./scene";

describe("sliding-puzzle scene", () => {
  it("creates, slides, hints and restarts without a canvas", () => {
    const shell = new GameShell({
      title: slidingPuzzleGame.meta.name,
      chips: slidingPuzzleGame.meta.hud?.map((chip) => ({
        key: chip.key,
        label: chip.label,
        value: chip.initial,
      })),
      pad: slidingPuzzleGame.meta.pad ?? null,
    });
    const game = slidingPuzzleGame.create({ shell });
    const scene = game.scenes[0] as SlidingPuzzleScene | undefined;
    expect(scene).toBeDefined();
    if (!scene) return;

    scene.create();
    scene.update();

    const session = (scene as unknown as {
      session: { tiles: number[]; moves: number; over: boolean; levelIndex: number };
    }).session;
    expect(session.tiles).toHaveLength(9);

    const keyboard = scene.input.keyboard as unknown as {
      fire: (event: string, payload?: unknown) => void;
    } | null;
    keyboard?.fire("keydown-UP", {});
    expect(session.moves).toBe(1);
    scene.update();

    scene.hint();
    scene.shuffleCheat();
    scene.resetTimeCheat();
    scene.solveCheat();
    scene.restartLevel();
    scene.nextLevel();
    expect(session.levelIndex).toBe(2);

    scene.loadLevel(7);
    expect(session.levelIndex).toBe(7);

    scene.setPaused(true);
    scene.setPaused(false);
    scene.update();

    game.destroy();
    shell.destroy();
  });
});
