// @vitest-environment happy-dom
import { describe, expect, it, vi } from "vitest";

// happy-dom has no canvas, so Phaser is replaced by tiny drawing stubs. The
// harness keeps the registered keyboard handler and pending timer callbacks so
// the test can drive a real roll through the scene's own input path.
const harness = vi.hoisted(() => ({
  keys: new Map<string, (event: unknown) => void>(),
  timers: [] as Array<() => void>,
  texts: 0,
  graphics: 0,
  zones: 0,
}));

vi.mock("phaser", () => {
  class Graphics {
    constructor() {
      harness.graphics += 1;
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
    setDepth(): this {
      return this;
    }
    add(): this {
      return this;
    }
    removeAll(): this {
      return this;
    }
  }

  class Text {
    x = 0;
    y = 0;
    width = 0;
    height = 0;
    constructor() {
      harness.texts += 1;
    }
    setOrigin(): this {
      return this;
    }
    setDepth(): this {
      return this;
    }
    setVisible(): this {
      return this;
    }
    setPosition(x: number, y: number): this {
      this.x = x;
      this.y = y;
      return this;
    }
    setX(x: number): this {
      this.x = x;
      return this;
    }
    setText(): this {
      return this;
    }
    setAlpha(): this {
      return this;
    }
  }

  class Zone {
    constructor() {
      harness.zones += 1;
    }
    setOrigin(): this {
      return this;
    }
    setInteractive(): this {
      return this;
    }
    on(): this {
      return this;
    }
  }

  class TileSprite {
    setOrigin(): this {
      return this;
    }
    setDepth(): this {
      return this;
    }
    setSize(): this {
      return this;
    }
  }

  class Scene {
    add = {
      container: () => new Container(),
      graphics: () => new Graphics(),
      text: () => new Text(),
      zone: () => new Zone(),
      tileSprite: () => new TileSprite(),
    };
    time = {
      delayedCall: (_ms: number, callback: () => void) => {
        harness.timers.push(callback);
        return { remove: () => undefined };
      },
    };
    scale = { width: 900, height: 640, on: () => undefined, off: () => undefined };
    input = {
      on: () => undefined,
      off: () => undefined,
      keyboard: {
        on: (event: string, handler: (payload: unknown) => void, context?: unknown) => {
          harness.keys.set(event, context ? handler.bind(context) : handler);
        },
        off: () => undefined,
        removeAllListeners: () => undefined,
      },
    };
    textures = { exists: () => false, createCanvas: () => null };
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
      Math: {
        Clamp: (value: number, min: number, max: number) => Math.min(max, Math.max(min, value)),
      },
    },
  };
});

import { GameShell } from "../../shell/GameShell";
import { diceRollerGame } from "./index";
import type { DiceRollerScene } from "./scene";

/** Runs queued timer callbacks (bot turn, roll shuffle, result dialog). */
function flushTimers(limit = 200): void {
  let guard = 0;
  while (harness.timers.length > 0 && guard < limit) {
    guard += 1;
    const next = harness.timers.shift();
    next?.();
  }
}

describe("dice-roller scene", () => {
  it("draws the table, rolls, hints, cheats and restarts without a canvas", () => {
    const shell = new GameShell({
      title: diceRollerGame.meta.name,
      chips: diceRollerGame.meta.hud?.map((chip) => ({
        key: chip.key,
        label: chip.label,
        value: chip.initial,
      })),
      pad: diceRollerGame.meta.pad ?? null,
    });
    const game = diceRollerGame.create({ shell });
    const scene = game.scenes[0] as DiceRollerScene | undefined;
    expect(scene).toBeDefined();
    if (!scene) return;

    scene.create();
    expect(harness.texts).toBeGreaterThan(0);
    expect(harness.graphics).toBeGreaterThan(0);
    expect(harness.zones).toBeGreaterThan(0);
    scene.update();
    flushTimers();

    scene.showHint();
    scene.cheat("rolls");
    scene.cheat("lucky");
    scene.cheat("skip");

    // Space is wired through the scene's keyboard handler, like a real press.
    harness.keys.get("keydown")?.({
      code: "Space",
      preventDefault: () => undefined,
      target: null,
    });
    flushTimers();

    scene.cheat("points");
    flushTimers();

    scene.restartLevel();
    scene.nextLevel();
    scene.prevLevel();
    scene.setPaused(true);
    scene.setPaused(false);
    scene.update();

    expect(diceRollerGame.meta.pixelArt).toBe(true);

    game.destroy();
    shell.destroy();
  });
});
