// @vitest-environment happy-dom
import { describe, expect, it, vi } from "vitest";

// happy-dom has no canvas, so Phaser is replaced by tiny drawing stubs. This
// exercises mount, layout, render and input paths without a renderer.
const state = vi.hoisted(() => ({
  pointerHandlers: new Map<string, (...args: unknown[]) => void>(),
  keyHandlers: new Map<string, (event?: unknown) => void>(),
}));

vi.mock("phaser", () => {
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
    setColor(..._args: unknown[]): this {
      return this;
    }
    add(..._args: unknown[]): this {
      return this;
    }
    removeAll(..._args: unknown[]): this {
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
      container: (..._args: unknown[]): NodeStub => new NodeStub(),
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
      mouse: { disableContextMenu: (..._args: unknown[]): void => undefined },
    };
    cameras = { main: { setBackgroundColor: (..._args: unknown[]): void => undefined } };
    events = { once: (..._args: unknown[]): void => undefined };
    tweens = {
      add: (): { remove: () => void; stop: () => void } => ({
        remove: () => undefined,
        stop: () => undefined,
      }),
    };
    time = {
      now: 0,
      delayedCall: (): { remove: (...args: unknown[]) => void } => ({ remove: () => undefined }),
    };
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
import { marbleBlastGame } from "./index";
import type { MarbleBlastScene } from "./scene";

function mount(): { shell: GameShell; scene: MarbleBlastScene } {
  const shell = new GameShell({
    title: marbleBlastGame.meta.name,
    chips: marbleBlastGame.meta.hud?.map((chip) => ({
      key: chip.key,
      label: chip.label,
      value: chip.initial,
    })),
    pad: marbleBlastGame.meta.pad ?? null,
  });
  const game = marbleBlastGame.create({ shell });
  const scene = game.scenes[0] as MarbleBlastScene;
  scene.create();
  shell.hideDialog("help");
  return { shell, scene };
}

function keyDown(code: string): void {
  state.keyHandlers.get("keydown")?.({
    code,
    target: null,
    ctrlKey: false,
    metaKey: false,
    altKey: false,
    repeat: false,
    preventDefault: () => undefined,
  });
}

function keyUp(code: string): void {
  state.keyHandlers.get("keyup")?.({ code });
}

describe("marble-blast scene", () => {
  it("mounts, renders and routes keyboard input", () => {
    const { shell, scene } = mount();
    scene.update(0, 16);
    keyDown("ArrowLeft");
    scene.update(16, 16);
    keyDown("Space");
    keyDown("KeyS");
    keyDown("KeyK");
    scene.update(32, 16);
    keyUp("ArrowLeft");
    expect(shell.root.querySelector("[data-shell-stage]")).not.toBeNull();
    shell.destroy();
  });

  it("aims and fires from pointer input", () => {
    const { shell, scene } = mount();
    const pointer = { x: 500, y: 240, event: null, rightButtonDown: () => false };
    state.pointerHandlers.get("pointermove")?.(pointer);
    state.pointerHandlers.get("pointerdown")?.(pointer);
    state.pointerHandlers.get("pointerup")?.(pointer);
    const right = { ...pointer, rightButtonDown: () => true };
    state.pointerHandlers.get("pointerdown")?.(right);
    scene.update(0, 16);
    shell.destroy();
  });

  it("opens help and cheats from the keyboard", () => {
    const { shell } = mount();
    keyDown("KeyH");
    expect(shell.isDialogOpen("help")).toBe(true);
    keyDown("KeyH");
    expect(shell.isDialogOpen("help")).toBe(false);
    keyDown("KeyC");
    expect(shell.isDialogOpen("cheats")).toBe(true);
    keyDown("KeyC");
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

  it("restarts and advances the level", () => {
    const { shell, scene } = mount();
    scene.restartLevel();
    scene.nextLevel();
    scene.update(0, 16);
    shell.destroy();
  });
});
