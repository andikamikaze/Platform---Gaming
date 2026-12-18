// @vitest-environment happy-dom
import { describe, expect, it, vi } from "vitest";

// happy-dom has no canvas, so Phaser is replaced by tiny drawing stubs. This
// exercises the scene's create/render/input code paths without booting Phaser.
vi.mock("phaser", () => {
  class Stub {
    x = 0;
    y = 0;
    alpha = 1;
    scale = 1;
    width = 0;

    setDepth(): this {
      return this;
    }
    setOrigin(): this {
      return this;
    }
    setAlpha(value = 1): this {
      this.alpha = value;
      return this;
    }
    setScale(value = 1): this {
      this.scale = value;
      return this;
    }
    setPosition(x = 0, y = 0): this {
      this.x = x;
      this.y = y;
      return this;
    }
    setVisible(): this {
      return this;
    }
    setText(): this {
      return this;
    }
    setShadow(): this {
      return this;
    }
    setColor(): this {
      return this;
    }
    setY(value = 0): this {
      this.y = value;
      return this;
    }
    setStrokeStyle(): this {
      return this;
    }
    add(): this {
      return this;
    }
    destroy(): void {}
    clear(): void {}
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

  class Scene {
    add = {
      graphics: () => new Stub(),
      container: () => new Stub(),
      text: () => new Stub(),
    };
    tweens = { add: () => ({ stop: () => undefined }) };
    scale = { width: 900, height: 640, on: () => undefined, off: () => undefined };
    keyboardHandlers = new Map<string, () => void>();
    input = {
      keyboard: {
        on: (event: string, handler: () => void) => {
          this.keyboardHandlers.set(event, handler);
        },
        removeAllListeners: () => this.keyboardHandlers.clear(),
        fireKey: (event: string) => {
          this.keyboardHandlers.get(event)?.();
        },
      },
      on: () => undefined,
      off: () => undefined,
      mouse: { disableContextMenu: () => undefined },
    };
    cameras = { main: { setBackgroundColor: () => undefined, shake: () => undefined } };
    events = { once: () => undefined };
    scene = { pause: () => undefined, resume: () => undefined };

    constructor(_key?: string) {}
  }

  return {
    default: {
      Scene,
      Scenes: { Events: { SHUTDOWN: "shutdown" } },
      Math: {
        Clamp: (value: number, min: number, max: number) => Math.max(min, Math.min(max, value)),
        Easing: { Stepped: (value: number) => value },
      },
    },
  };
});

import { GameShell } from "../../shell/GameShell";
import { lostIslandGame } from "./index";
import { fitBoardScale, type LostIslandScene } from "./scene";

describe("lost-island board zoom", () => {
  it("fills a desktop stage instead of snapping down to a whole step", () => {
    const scale = fitBoardScale(1520, 756);
    expect(scale).toBeGreaterThan(1.5);
    // Height is the limiting edge: the board fills it minus margin and bezel.
    expect(scale).toBeCloseTo((756 - 16 - 6 - 14) / 418, 5);
  });

  it("keeps the whole board on a phone portrait stage", () => {
    const scale = fitBoardScale(390, 700, 130);
    expect(scale).toBeLessThan(1);
    expect(570 * scale).toBeLessThanOrEqual(390 - 20 + 0.001);
  });

  it("clamps degenerate and huge stages to a usable range", () => {
    expect(fitBoardScale(0, 0)).toBeGreaterThanOrEqual(0.12);
    expect(fitBoardScale(10000, 10000)).toBe(3.2);
  });
});

describe("lost-island scene", () => {
  it("creates, renders, opens the panels and restarts without a canvas", () => {
    const shell = new GameShell({
      title: lostIslandGame.meta.name,
      chips: lostIslandGame.meta.hud?.map((chip) => ({
        key: chip.key,
        label: chip.label,
        value: chip.initial,
      })),
      pad: lostIslandGame.meta.pad ?? null,
    });
    const game = lostIslandGame.create({ shell });
    const scene = game.scenes[0] as LostIslandScene | undefined;
    expect(scene).toBeDefined();
    if (!scene) return;

    scene.create();
    scene.update(0, 16);

    const keyboard = scene.input.keyboard as unknown as { fireKey: (event: string) => void } | null;
    keyboard?.fireKey("keydown-B");
    expect(shell.isDialogOpen("bag")).toBe(true);
    shell.hideDialog("bag");

    keyboard?.fireKey("keydown-K");
    expect(shell.isDialogOpen("craft")).toBe(true);
    shell.hideDialog("craft");

    scene.hint();
    scene.update(16, 16);

    game.pause?.(true);
    game.pause?.(false);
    game.restart?.();
    scene.update(32, 16);

    game.destroy();
    shell.destroy();
  });
});
