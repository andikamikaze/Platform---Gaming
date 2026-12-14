// @vitest-environment happy-dom
import { describe, expect, it, vi } from "vitest";

// happy-dom has no canvas, so Phaser is replaced by tiny drawing stubs. This
// exercises the scene's create/render/input code paths without booting Phaser.
vi.mock("phaser", () => {
  class Stub {
    x = 0;
    y = 0;
    alpha = 1;
    visible = true;
    width = 0;
    text = "";
    color = "";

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
    setScale(): this {
      return this;
    }
    setRotation(): this {
      return this;
    }
    setPosition(x = 0, y = 0): this {
      this.x = x;
      this.y = y;
      return this;
    }
    setX(value = 0): this {
      this.x = value;
      return this;
    }
    setY(value = 0): this {
      this.y = value;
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
    setVisible(value = true): this {
      this.visible = value;
      return this;
    }
    setShadow(): this {
      return this;
    }
    setSize(): this {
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
  }

  class Scene {
    add = {
      graphics: () => new Stub(),
      container: () => new Stub(),
      text: () => new Stub(),
      rectangle: () => new Stub(),
      image: () => new Stub(),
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
import { caveExplorerGame } from "./index";
import type { CaveExplorerScene } from "./scene";

describe("cave-explorer scene", () => {
  it("creates, renders, takes input and finishes a run without a canvas", () => {
    const shell = new GameShell({
      title: caveExplorerGame.meta.name,
      chips: caveExplorerGame.meta.hud?.map((chip) => ({
        key: chip.key,
        label: chip.label,
        value: chip.initial,
      })),
      pad: caveExplorerGame.meta.pad ?? null,
    });
    const game = caveExplorerGame.create({ shell });
    const scene = game.scenes[0] as CaveExplorerScene | undefined;
    expect(scene).toBeDefined();
    if (!scene) return;

    scene.create();
    scene.update(0, 16);
    scene.update(16, 16);

    // Keyboard handlers are wired to the session's held keys.
    const keyboard = scene.input.keyboard as unknown as { fireKey: (event: string) => void } | null;
    keyboard?.fireKey("keydown-RIGHT");
    scene.update(32, 16);
    keyboard?.fireKey("keyup-RIGHT");
    keyboard?.fireKey("keydown-SPACE");
    scene.update(48, 16);
    keyboard?.fireKey("keyup-SPACE");

    // Hint chip and countdown panel render over the cave.
    scene.hint();
    scene.update(64, 16);

    // Shell dialogs stay reachable.
    game.help?.();
    shell.hideDialog("help");
    game.cheats?.();
    shell.hideDialog("cheats");

    // Cheat toggles round-trip through the session.
    scene.toggleCheat("god");
    expect(scene.cheatState.god).toBe(true);
    scene.disableCheats();
    expect(scene.cheatState.god).toBe(false);

    // Pause / resume / restart keep the scene alive.
    game.pause?.(true);
    game.pause?.(false);
    game.restart?.();
    scene.update(80, 16);

    // Skip to the exit: once the race releases, the result dialog opens.
    scene.applyCheatAction("skip");
    keyboard?.fireKey("keydown-RIGHT");
    for (let i = 0; i < 240 && !shell.isDialogOpen("result"); i += 1) {
      scene.update(96 + i * 16, 16);
    }
    keyboard?.fireKey("keyup-RIGHT");
    expect(shell.isDialogOpen("result")).toBe(true);
    shell.hideDialog("result");

    game.destroy();
    shell.destroy();
  });
});
