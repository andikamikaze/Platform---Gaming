// @vitest-environment happy-dom
import { describe, expect, it, vi } from "vitest";

// happy-dom has no canvas, so Phaser is replaced by tiny drawing stubs. This
// exercises mount, layout, render and input paths without a renderer.
const state = vi.hoisted(() => ({
  pointerHandlers: new Map<string, (...args: unknown[]) => void>(),
  keyHandlers: new Map<string, (event?: unknown) => void>(),
}));

vi.mock("phaser", () => {
  class CanvasTextureStub {
    key = "tetris-desk";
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
    setScale(..._args: unknown[]): this {
      return this;
    }
    setText(..._args: unknown[]): this {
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
    destroy(): void {}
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
        removeAllListeners: (..._args: unknown[]): void => undefined,
      },
      mouse: { disableContextMenu: (..._args: unknown[]): void => undefined },
    };
    cameras = { main: { setBackgroundColor: (..._args: unknown[]): void => undefined } };
    events = { once: (..._args: unknown[]): void => undefined };
    textures = {
      exists: (): boolean => false,
      createCanvas: (..._args: unknown[]): CanvasTextureStub => texture,
    };
    tweens = { add: (): { stop: () => void } => ({ stop: () => undefined }) };
    time = { now: 0 };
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
import { tetrisGame } from "./index";
import type { TetrisScene } from "./scene";

function mount(): { shell: GameShell; scene: TetrisScene } {
  const shell = new GameShell({
    title: tetrisGame.meta.name,
    chips: tetrisGame.meta.hud?.map((chip) => ({
      key: chip.key,
      label: chip.label,
      value: chip.initial,
    })),
    pad: tetrisGame.meta.pad ?? null,
  });
  const game = tetrisGame.create({ shell });
  const scene = game.scenes[0] as TetrisScene;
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

describe("tetris scene", () => {
  it("mounts, renders and handles keyboard input", () => {
    const { shell, scene } = mount();
    scene.update(0, 16);
    key("KeyA");
    key("KeyW");
    key("KeyJ");
    key("KeyL");
    key("Space");
    key("KeyR");
    scene.update(16, 16);
    expect(shell.root.querySelector("[data-shell-stage]")).not.toBeNull();
    shell.destroy();
  });

  it("lays out the duel mode and returns to solo", () => {
    const { shell, scene } = mount();
    scene.toggleMode();
    scene.update(0, 16);
    scene.toggleMode();
    scene.update(16, 16);
    expect(shell.isDialogOpen()).toBe(false);
    shell.destroy();
  });

  it("opens help and cheats from the keyboard", () => {
    const { shell } = mount();
    key("KeyH");
    expect(shell.isDialogOpen("help")).toBe(true);
    key("KeyH");
    expect(shell.isDialogOpen("help")).toBe(false);
    key("KeyC");
    expect(shell.isDialogOpen("cheats")).toBe(true);
    key("KeyC");
    expect(shell.isDialogOpen("cheats")).toBe(false);
    shell.destroy();
  });

  it("pauses, resumes and shows a hint", () => {
    const { shell, scene } = mount();
    scene.setPaused(true);
    scene.update(0, 16);
    scene.setPaused(false);
    scene.hint();
    scene.update(16, 16);
    shell.destroy();
  });

  it("routes pointer input through the shared handlers", () => {
    const { shell, scene } = mount();
    const pointer = {
      x: 480,
      y: 300,
      event: null,
      wasTouch: false,
      rightButtonDown: () => false,
    };
    state.pointerHandlers.get("pointermove")?.(pointer);
    state.pointerHandlers.get("pointermove")?.({ ...pointer, x: 520 });
    state.pointerHandlers.get("pointerdown")?.(pointer);
    state.pointerHandlers.get("pointerdown")?.({ ...pointer, rightButtonDown: () => true });
    state.pointerHandlers.get("pointerdown")?.({ ...pointer, wasTouch: true });
    state.pointerHandlers.get("wheel")?.(pointer, null, 0, 1);
    scene.update(0, 16);
    state.pointerHandlers.get("gameout")?.();
    shell.destroy();
  });
});
