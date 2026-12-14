// @vitest-environment happy-dom
import { beforeEach, describe, expect, it, vi } from "vitest";

// happy-dom has no canvas, so Phaser is replaced by tiny drawing stubs. This
// exercises mount, layout, render and input paths without a renderer.
const state = vi.hoisted(() => ({
  pointerHandlers: new Map<string, (...args: unknown[]) => void>(),
  keyHandlers: new Map<string, (event?: unknown) => void>(),
}));

vi.mock("phaser", () => {
  class CanvasTextureStub {
    context = {
      fillStyle: "#000000",
      fillRect: (..._args: unknown[]): void => undefined,
    };
    refresh(): this {
      return this;
    }
  }

  const texture = new CanvasTextureStub();

  class NodeStub {
    setDepth(..._args: unknown[]): this {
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
    setSize(..._args: unknown[]): this {
      return this;
    }
    setScrollFactor(..._args: unknown[]): this {
      return this;
    }
    setText(..._args: unknown[]): this {
      return this;
    }
    setColor(..._args: unknown[]): this {
      return this;
    }
    setAlpha(..._args: unknown[]): this {
      return this;
    }
    clear(): this {
      return this;
    }
    fillStyle(..._args: unknown[]): this {
      return this;
    }
    fillRect(..._args: unknown[]): this {
      return this;
    }
  }

  class CameraStub {
    width = 960;
    height = 600;
    zoom = 1;
    scrollX = 0;
    scrollY = 0;
    worldView = { x: 0, y: 0, width: 960, height: 600 };
    setBackgroundColor(..._args: unknown[]): this {
      return this;
    }
    setZoom(value: number): this {
      this.zoom = value;
      return this;
    }
    setScroll(..._args: unknown[]): this {
      return this;
    }
    setSize(..._args: unknown[]): this {
      return this;
    }
    ignore(..._args: unknown[]): this {
      return this;
    }
    getWorldPoint(x: number, y: number): { x: number; y: number } {
      return { x, y };
    }
  }

  class SceneStub {
    add = {
      graphics: (..._args: unknown[]): NodeStub => new NodeStub(),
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
      on: (event: string, handler: (...args: unknown[]) => void, context?: unknown): void => {
        state.pointerHandlers.set(event, handler.bind(context));
      },
      off: (..._args: unknown[]): void => undefined,
      keyboard: {
        on: (event: string, handler: (event?: unknown) => void, context?: unknown): void => {
          state.keyHandlers.set(event, handler.bind(context));
        },
        off: (..._args: unknown[]): void => undefined,
      },
    };
    cameras = {
      main: new CameraStub(),
      add: (..._args: unknown[]): CameraStub => new CameraStub(),
    };
    events = { once: (..._args: unknown[]): void => undefined };
    textures = {
      exists: (): boolean => false,
      createCanvas: (..._args: unknown[]): CanvasTextureStub => texture,
    };
    tweens = { add: (): { stop: () => void } => ({ stop: () => undefined }) };
    time = { delayedCall: (): { remove: () => void } => ({ remove: () => undefined }) };
    scene = { pause: (): void => undefined, resume: (): void => undefined };
  }

  return {
    default: {
      Scene: SceneStub,
      Scenes: { Events: { SHUTDOWN: "shutdown" } },
    },
  };
});

import { GameShell } from "../../shell/GameShell";
import { holeIoGame } from "./index";
import type { HoleIoScene } from "./scene";

function mount(): { shell: GameShell; scene: HoleIoScene } {
  const shell = new GameShell({
    title: holeIoGame.meta.name,
    chips: holeIoGame.meta.hud?.map((chip) => ({
      key: chip.key,
      label: chip.label,
      value: chip.initial,
    })),
    pad: holeIoGame.meta.pad ?? null,
  });
  const game = holeIoGame.create({ shell });
  const scene = game.scenes[0] as HoleIoScene;
  scene.create();
  return { shell, scene };
}

function key(code: string): void {
  state.keyHandlers.get("keydown")?.({
    code,
    target: null,
    ctrlKey: false,
    metaKey: false,
    altKey: false,
    preventDefault: () => undefined,
  });
}

describe("hole-io scene", () => {
  beforeEach(() => localStorage.clear());

  it("mounts the play route and renders the arena", () => {
    const { shell, scene } = mount();
    scene.update(0, 16);
    expect(shell.root.querySelector("[data-shell-stage]")).not.toBeNull();
    expect(localStorage.getItem("gamespace.v2.hole-io")).not.toBeNull();
    shell.destroy();
  });

  it("steers with the keyboard and the pointer", () => {
    const { shell, scene } = mount();
    key("ArrowRight");
    scene.update(0, 16);
    state.pointerHandlers.get("pointerdown")?.({ x: 420, y: 260, button: 0 });
    scene.update(16, 16);
    state.pointerHandlers.get("pointermove")?.({ x: 440, y: 280, button: 0 });
    state.pointerHandlers.get("pointerup")?.();
    state.keyHandlers.get("keyup")?.({ code: "ArrowRight" });
    scene.update(32, 16);
    expect(shell.root.querySelector("[data-shell-stage]")).not.toBeNull();
    shell.destroy();
  });

  it("opens help and cheats, and restarts the level", () => {
    const { shell, scene } = mount();
    key("KeyH");
    expect(shell.isDialogOpen("help")).toBe(true);
    key("KeyH");
    expect(shell.isDialogOpen("help")).toBe(false);
    key("KeyC");
    expect(shell.isDialogOpen("cheats")).toBe(true);
    key("KeyC");
    expect(shell.isDialogOpen("cheats")).toBe(false);
    scene.restartLevel();
    scene.update(0, 16);
    shell.destroy();
  });

  it("pauses, resumes and navigates levels", () => {
    const { shell, scene } = mount();
    scene.setPaused(true);
    scene.update(0, 16);
    scene.setPaused(false);
    scene.nextLevel();
    scene.update(16, 16);
    scene.previousLevel();
    scene.update(32, 16);
    expect(scene.levelIndex).toBeGreaterThanOrEqual(1);
    shell.destroy();
  });
});
