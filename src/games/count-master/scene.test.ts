// @vitest-environment happy-dom
import { beforeEach, describe, expect, it, vi } from "vitest";

// happy-dom has no canvas, so Phaser is replaced by tiny drawing stubs. This
// exercises the scene's mount, layout, render, input and dialog paths without
// a renderer.
const state = vi.hoisted(() => ({
  pointerHandlers: new Map<string, (...args: unknown[]) => void>(),
  keyHandlers: new Map<string, (event?: unknown) => void>(),
}));

vi.mock("phaser", () => {
  class CanvasTextureStub {
    key = "count-master-desk";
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
    x = 0;
    y = 0;
    setDepth(..._args: unknown[]): this {
      return this;
    }
    setOrigin(..._args: unknown[]): this {
      return this;
    }
    setVisible(..._args: unknown[]): this {
      return this;
    }
    setPosition(x = 0, y = 0): this {
      this.x = x;
      this.y = y;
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
    setColor(..._args: unknown[]): this {
      return this;
    }
    setAlpha(..._args: unknown[]): this {
      return this;
    }
    add(..._args: unknown[]): this {
      return this;
    }
    setMask(..._args: unknown[]): this {
      return this;
    }
    createGeometryMask(): unknown {
      return {};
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
      container: (..._args: unknown[]): NodeStub => new NodeStub(),
    };
    make = {
      graphics: (..._args: unknown[]): NodeStub => new NodeStub(),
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
    cameras = { main: { setBackgroundColor: (..._args: unknown[]): void => undefined } };
    events = { once: (..._args: unknown[]): void => undefined };
    textures = {
      exists: (): boolean => false,
      createCanvas: (..._args: unknown[]): CanvasTextureStub => texture,
    };
    time = {
      delayedCall: (_ms: number, callback: () => void): { remove: () => void } => {
        callback();
        return { remove: (): void => undefined };
      },
    };
    scene = { pause: (..._args: unknown[]): void => undefined, resume: (..._args: unknown[]): void => undefined };
  }

  return {
    default: {
      Scene: SceneStub,
      Scenes: { Events: { SHUTDOWN: "shutdown" } },
    },
  };
});

import { GameShell } from "../../shell/GameShell";
import type { CountMasterSession } from "./session";
import { countMasterGame } from "./index";
import type { CountMasterScene } from "./scene";

function mount(): { shell: GameShell; scene: CountMasterScene } {
  const shell = new GameShell({
    title: countMasterGame.meta.name,
    chips: countMasterGame.meta.hud?.map((chip) => ({
      key: chip.key,
      label: chip.label,
      value: chip.initial,
    })),
    pad: countMasterGame.meta.pad ?? null,
  });
  const game = countMasterGame.create({ shell });
  const scene = game.scenes[0] as CountMasterScene;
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
    repeat: false,
    preventDefault: () => undefined,
  });
}

function tick(scene: CountMasterScene, frames: number): void {
  for (let index = 0; index < frames; index += 1) scene.update(index * 16, 16);
}

describe("count-master scene", () => {
  beforeEach(() => localStorage.clear());

  it("mounts the retro window and renders a live run", () => {
    const { shell, scene } = mount();
    expect(countMasterGame.meta.pixelArt).toBe(true);
    tick(scene, 240);
    expect(shell.root.querySelector("[data-shell-stage]")).not.toBeNull();
    shell.destroy();
  });

  it("steers by dragging inside the play well and by keyboard", () => {
    const { shell, scene } = mount();
    tick(scene, 200);
    state.pointerHandlers.get("pointerdown")?.({
      leftButtonDown: () => true,
      x: 480,
      y: 300,
    });
    state.pointerHandlers.get("pointermove")?.({ x: 520, y: 300 });
    state.pointerHandlers.get("pointerup")?.();
    key("ArrowLeft");
    tick(scene, 20);
    key("ArrowRight");
    tick(scene, 20);
    expect(shell.isDialogOpen()).toBe(false);
    shell.destroy();
  });

  it("opens help and cheats from the keyboard", () => {
    const { shell, scene } = mount();
    key("KeyH");
    expect(shell.isDialogOpen("help")).toBe(true);
    shell.hideDialog("help");
    key("KeyC");
    expect(shell.isDialogOpen("cheats")).toBe(true);
    shell.hideDialog("cheats");
    tick(scene, 1);
    shell.destroy();
  });

  it("shows the result dialog and confirms it with Enter", () => {
    const { shell, scene } = mount();
    const session = (scene as unknown as { session: CountMasterSession }).session;
    session.run.phase = "done";
    session.run.winner = true;
    session.run.runner.finished = true;
    scene.update(0, 16);
    expect(shell.isDialogOpen("result")).toBe(true);
    key("Enter");
    expect(shell.isDialogOpen("result")).toBe(false);
    shell.destroy();
  });
});
