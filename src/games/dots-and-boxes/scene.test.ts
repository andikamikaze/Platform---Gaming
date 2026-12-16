// @vitest-environment happy-dom
import { describe, expect, it, vi } from "vitest";

// happy-dom has no canvas, so Phaser is replaced by tiny drawing stubs. This
// exercises the scene's create/render/input/cheat code paths.
const captured = vi.hoisted(() => ({
  zones: [] as Array<{ handlers: Map<string, () => void> }>,
}));

vi.mock("phaser", () => {
  class Stub {
    x = 0;
    y = 0;
    text = "";
    color = "";
    visible = true;

    setDepth(): this {
      return this;
    }
    setOrigin(): this {
      return this;
    }
    setVisible(value = true): this {
      this.visible = value;
      return this;
    }
    setFontSize(): this {
      return this;
    }
    setPosition(x = 0, y = 0): this {
      this.x = x;
      this.y = y;
      return this;
    }
    setText(value = ""): this {
      this.text = value;
      return this;
    }
    setColor(value = ""): this {
      this.color = value;
      return this;
    }
    setSize(): this {
      return this;
    }
    setInteractive(): this {
      return this;
    }
    on(_event: string, _handler: () => void): this {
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
    fillRect(): void {}
  }

  class Zone extends Stub {
    handlers = new Map<string, () => void>();

    constructor(..._args: unknown[]) {
      super();
      captured.zones.push(this);
    }

    on(event: string, handler: () => void): this {
      this.handlers.set(event, handler);
      return this;
    }
  }

  class Scene {
    add = {
      graphics: () => new Stub(),
      container: () => new Stub(),
      text: () => new Stub(),
      zone: () => new Zone(),
    };
    tweens = { add: () => ({ stop: () => undefined }), killAll: () => undefined };
    time = { delayedCall: () => ({ remove: () => undefined }) };
    scale = { width: 900, height: 640, on: () => undefined, off: () => undefined };
    keyboardHandlers = new Map<string, (event?: { preventDefault: () => void }) => void>();
    input = {
      keyboard: {
        on: (event: string, handler: (event?: { preventDefault: () => void }) => void) => {
          this.keyboardHandlers.set(event, handler);
        },
        removeAllListeners: () => this.keyboardHandlers.clear(),
        fireKey: (event: string) =>
          this.keyboardHandlers.get(event)?.({ preventDefault: () => undefined }),
      },
      mouse: { disableContextMenu: () => undefined },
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
    },
  };
});

import { GameShell } from "../../shell/GameShell";
import { dotsAndBoxesGame } from "./index";
import type { DotsAndBoxesScene } from "./scene";

describe("dots-and-boxes scene", () => {
  it("creates, renders, takes input and restarts without a canvas", () => {
    const shell = new GameShell({
      title: dotsAndBoxesGame.meta.name,
      chips: dotsAndBoxesGame.meta.hud?.map((chip) => ({
        key: chip.key,
        label: chip.label,
        value: chip.initial,
      })),
      pad: dotsAndBoxesGame.meta.pad ?? null,
    });
    const game = dotsAndBoxesGame.create({ shell });
    const scene = game.scenes[0] as DotsAndBoxesScene | undefined;
    expect(scene).toBeDefined();
    if (!scene) return;

    scene.create();
    scene.update(0, 16);
    scene.update(16, 16);

    // Keyboard aim + play, then let the bot answer.
    const keyboard = scene.input.keyboard as unknown as
      | { fireKey: (event: string) => void }
      | null;
    keyboard?.fireKey("keydown-RIGHT");
    keyboard?.fireKey("keydown-DOWN");
    keyboard?.fireKey("keydown-ENTER");
    scene.update(32, 600);
    scene.update(48, 16);

    // Pointer path: hover and tap the first edge hit zone.
    const zone = captured.zones[0];
    expect(zone).toBeDefined();
    zone?.handlers.get("pointerover")?.();
    zone?.handlers.get("pointerout")?.();
    zone?.handlers.get("pointerdown")?.();

    // Cheats redraw the board with hint and side-count overlays.
    scene.hintCheat();
    expect(scene.toggleCountsCheat()).toBe(true);
    expect(scene.toggleDumbCheat()).toBe(true);
    scene.toggleCountsCheat();
    scene.toggleDumbCheat();
    scene.undoCheat();
    scene.skipBotCheat();
    scene.autoClaimCheat();

    // Shell dialogs and pause/resume stay reachable.
    game.help?.();
    shell.hideDialog("help");
    game.cheats?.();
    shell.hideDialog("cheats");
    game.pause?.(true);
    game.pause?.(false);

    scene.restartLevel();
    scene.nextLevel();
    scene.update(64, 16);

    game.destroy();
    shell.destroy();
  });
});
