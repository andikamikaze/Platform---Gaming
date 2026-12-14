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
    setText(): this {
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
    fillRoundedRect(): this {
      return this;
    }
    strokeRoundedRect(): this {
      return this;
    }
    fillCircle(): this {
      return this;
    }
    strokeCircle(): this {
      return this;
    }
    beginPath(): this {
      return this;
    }
    moveTo(): this {
      return this;
    }
    lineTo(): this {
      return this;
    }
    closePath(): this {
      return this;
    }
    fillPath(): this {
      return this;
    }
    strokePath(): this {
      return this;
    }
    lineBetween(): this {
      return this;
    }
  }

  class Scene {
    add = {
      graphics: () => new Stub(),
      container: () => new Stub(),
      text: () => new Stub(),
      rectangle: () => new Stub(),
      circle: () => new Stub(),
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
      },
    },
  };
});

import { GameShell } from "../../shell/GameShell";
import { miniDungeonGame } from "./index";
import type { MiniDungeonScene } from "./scene";

describe("dungeon scene", () => {
  it("creates, renders, updates, pauses and restarts without a canvas", () => {
    const shell = new GameShell({
      title: miniDungeonGame.meta.name,
      chips: miniDungeonGame.meta.hud?.map((chip) => ({
        key: chip.key,
        label: chip.label,
        value: chip.initial,
      })),
      pad: miniDungeonGame.meta.pad ?? null,
    });
    const game = miniDungeonGame.create({ shell });
    const scene = game.scenes[0] as MiniDungeonScene | undefined;
    expect(scene).toBeDefined();
    if (!scene) return;

    scene.create();
    scene.update(0, 16);

    const session = (
      scene as unknown as {
        session: {
          state: { players: Array<{ x: number }> };
          applyCheat: (cheat: "key" | "warp") => boolean;
        };
      }
    ).session;
    const startX = session.state.players[0]?.x ?? 0;
    const keyboard = scene.input.keyboard as unknown as { fireKey: (event: string) => void } | null;

    // Keyboard: step right, then wait a beat.
    keyboard?.fireKey("keydown-RIGHT");
    expect(session.state.players[0]?.x).toBe(startX + 1);
    keyboard?.fireKey("keydown-SPACE");

    // Touch stick: dragging right feeds the scene through consumePress.
    const base = shell.root.querySelector<HTMLElement>(".shell-stick-base");
    const stick = shell.root.querySelector<HTMLElement>(".shell-stick");
    if (base) {
      base.getBoundingClientRect = () =>
        ({ left: 0, top: 0, width: 120, height: 120 }) as unknown as DOMRect;
    }
    const pointer = (type: string, x: number, y: number): Event => {
      const event = new Event(type, { bubbles: true });
      Object.defineProperty(event, "pointerId", { value: 1 });
      Object.defineProperty(event, "clientX", { value: x });
      Object.defineProperty(event, "clientY", { value: y });
      return event;
    };
    stick?.dispatchEvent(pointer("pointerdown", 120, 60));
    scene.update(16, 16);
    expect(session.state.players[0]?.x).toBe(startX + 2);
    window.dispatchEvent(pointer("pointerup", 0, 0));

    scene.hint();
    scene.openLevels();
    shell.hideDialog("levels");
    game.help?.();
    shell.hideDialog("help");
    game.cheats?.();
    shell.hideDialog("cheats");
    game.pause?.(true);
    game.pause?.(false);
    game.restart?.();
    scene.update(32, 16);

    // Cheat to the exit: the session emits a result and the scene opens the dialog.
    session.applyCheat("key");
    session.applyCheat("warp");
    expect(shell.isDialogOpen("result")).toBe(true);
    shell.hideDialog("result");

    game.destroy();
    shell.destroy();
  });
});
