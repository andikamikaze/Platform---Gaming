// @vitest-environment happy-dom
import { describe, expect, it, vi } from "vitest";

// happy-dom has no canvas, so Phaser is replaced by tiny drawing stubs. This
// exercises layout/render/input code paths without a renderer.
const state = vi.hoisted(() => ({
  pointerHandlers: new Map<string, (pointer?: unknown) => void>(),
  keyHandlers: new Map<string, (event?: unknown) => void>(),
}));

vi.mock("phaser", () => {
  class NodeStub {
    visible = true;
    setDepth(..._args: unknown[]): this {
      return this;
    }
    setScrollFactor(..._args: unknown[]): this {
      return this;
    }
    setOrigin(..._args: unknown[]): this {
      return this;
    }
    setVisible(..._args: unknown[]): this {
      return this;
    }
    setPosition(..._args: unknown[]): this {
      return this;
    }
    setDisplaySize(..._args: unknown[]): this {
      return this;
    }
    setText(..._args: unknown[]): this {
      return this;
    }
    destroy(): void {}
    clear(): this {
      return this;
    }
    fillStyle(..._args: unknown[]): this {
      return this;
    }
    lineStyle(..._args: unknown[]): this {
      return this;
    }
    fillRect(..._args: unknown[]): this {
      return this;
    }
    fillRoundedRect(..._args: unknown[]): this {
      return this;
    }
    strokeRoundedRect(..._args: unknown[]): this {
      return this;
    }
    strokeRect(..._args: unknown[]): this {
      return this;
    }
    strokeCircle(..._args: unknown[]): this {
      return this;
    }
    fillCircle(..._args: unknown[]): this {
      return this;
    }
    fillEllipse(..._args: unknown[]): this {
      return this;
    }
    strokeEllipse(..._args: unknown[]): this {
      return this;
    }
    fillTriangle(..._args: unknown[]): this {
      return this;
    }
    lineBetween(..._args: unknown[]): this {
      return this;
    }
    generateTexture(..._args: unknown[]): this {
      return this;
    }
  }

  class CameraStub {
    scrollX = 0;
    scrollY = 0;
    zoom = 1;
    worldView = { x: 0, y: 0, width: 800, height: 500, right: 800, bottom: 500 };
    setBackgroundColor(..._args: unknown[]): this {
      return this;
    }
    setZoom(..._args: unknown[]): this {
      return this;
    }
    setBounds(..._args: unknown[]): this {
      return this;
    }
    centerOn(..._args: unknown[]): this {
      return this;
    }
    getWorldPoint(x: number, y: number): { x: number; y: number } {
      return { x, y };
    }
  }

  class SceneStub {
    add = {
      graphics: (..._args: unknown[]): NodeStub => new NodeStub(),
      image: (..._args: unknown[]): NodeStub => new NodeStub(),
      text: (..._args: unknown[]): NodeStub => new NodeStub(),
      tileSprite: (..._args: unknown[]): NodeStub => new NodeStub(),
    };
    scale = {
      width: 960,
      height: 600,
      on: (..._args: unknown[]): void => undefined,
      off: (..._args: unknown[]): void => undefined,
    };
    input = {
      on: (event: string, handler: (pointer?: unknown) => void, context?: unknown): void => {
        state.pointerHandlers.set(event, handler.bind(context));
      },
      off: (..._args: unknown[]): void => undefined,
      keyboard: {
        on: (event: string, handler: (event?: unknown) => void, context?: unknown): void => {
          state.keyHandlers.set(event, handler.bind(context));
        },
        off: (..._args: unknown[]): void => undefined,
        addKeys: (..._args: unknown[]): Record<string, unknown> => ({}),
      },
      mouse: { disableContextMenu: (): void => undefined },
    };
    cameras = { main: new CameraStub() };
    events = { once: (..._args: unknown[]): void => undefined };
    textures = {
      remove: (..._args: unknown[]): void => undefined,
      exists: (..._args: unknown[]): boolean => false,
      createCanvas: (..._args: unknown[]): Record<string, unknown> => ({
        context: { fillStyle: "", fillRect: (..._a: unknown[]): void => undefined },
        refresh: (): void => undefined,
      }),
    };
    time = { now: 0, delayedCall: (..._args: unknown[]): { remove: () => void } => ({ remove: () => undefined }) };
  }

  return {
    default: {
      Scene: SceneStub,
      Math: { Clamp: (v: number, a: number, b: number): number => Math.max(a, Math.min(b, v)) },
      Display: { Color: { HexStringToColor: (): { color: number } => ({ color: 0xffffff }) } },
      Scenes: { Events: { SHUTDOWN: "shutdown" } },
    },
  };
});

import { GameShell } from "../../shell/GameShell";
import { alienSiegeGame } from "./index";
import type { AlienSiegeScene } from "./scene";

function mount(): { shell: GameShell; scene: AlienSiegeScene } {
  const shell = new GameShell({
    title: alienSiegeGame.meta.name,
    chips: alienSiegeGame.meta.hud?.map((chip) => ({
      key: chip.key,
      label: chip.label,
      value: chip.initial,
    })),
    pad: alienSiegeGame.meta.pad ?? null,
  });
  const game = alienSiegeGame.create({ shell });
  const scene = game.scenes[0] as AlienSiegeScene;
  scene.create();
  return { shell, scene };
}

function pointer(button: number, x: number, y: number): Record<string, unknown> {
  return {
    button,
    x,
    y,
    isDown: button === 0,
    prevPosition: { x, y },
    event: new MouseEvent("pointerdown"),
    wasTouch: false,
  };
}

describe("alien-siege scene", () => {
  it("mounts, updates and handles pointer input without a renderer", () => {
    const { shell, scene } = mount();
    scene.update(0, 16);
    state.pointerHandlers.get("pointerdown")?.(pointer(0, 200, 200));
    state.pointerHandlers.get("pointerup")?.(pointer(0, 200, 200));
    state.pointerHandlers.get("pointerdown")?.(pointer(2, 300, 260));
    state.pointerHandlers.get("pointerup")?.(pointer(2, 300, 260));
    state.keyHandlers.get("keydown")?.({ code: "KeyI", target: null, ctrlKey: false, metaKey: false });
    scene.update(16, 16);
    scene.setPaused(true);
    scene.update(32, 16);
    scene.setPaused(false);
    scene.restartLevel();
    expect(scene.levelIndex).toBe(1);
    shell.destroy();
  });

  it("opens the shared actions drawer from the keyboard", () => {
    const { shell, scene } = mount();
    for (const [code, section] of [
      ["KeyB", "build"],
      ["KeyT", "defense"],
      ["KeyU", "units"],
      ["KeyR", "research"],
      ["KeyG", "powers"],
    ] as const) {
      state.keyHandlers.get("keydown")?.({ code, target: null, ctrlKey: false, metaKey: false });
      expect(shell.isActionsOpen(), code).toBe(true);
      const head = shell.root.querySelector(
        `[data-section="${section}"] .shell-action-section-head`,
      );
      expect(head?.getAttribute("aria-expanded"), code).toBe("true");
      shell.closeActions();
    }
    scene.update(0, 16);
    shell.destroy();
  });

  it("finishes a level through cheats and advances the campaign", () => {
    const { shell, scene } = mount();
    scene.cheat("win");
    scene.update(0, 16);
    expect(shell.isDialogOpen("result")).toBe(true);
    scene.nextLevel();
    expect(shell.isDialogOpen("result")).toBe(false);
    expect(scene.levelIndex).toBe(2);
    shell.destroy();
  });

  it("exposes the command entry points used by the dialogs", () => {
    const { shell, scene } = mount();
    scene.beginPlacement("pg");
    scene.queueUnit("inf");
    scene.startResearch("inf");
    scene.activatePower("drop");
    scene.cheat("speed");
    expect(scene.session.speed).toBe(2);
    scene.update(0, 16);
    scene.loadLevel(3);
    expect(scene.levelIndex).toBe(3);
    shell.destroy();
  });
});
