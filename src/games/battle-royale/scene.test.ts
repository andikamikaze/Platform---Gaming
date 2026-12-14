// @vitest-environment happy-dom
import { describe, expect, it, vi } from "vitest";

// happy-dom has no canvas, so Phaser is replaced by tiny drawing stubs. This
// exercises mount, map baking, layout, render and input paths without a renderer.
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
    setDisplaySize(..._args: unknown[]): this {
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
    clear(): this {
      return this;
    }
    destroy(): void {}
    fillStyle(..._args: unknown[]): this {
      return this;
    }
    fillRect(..._args: unknown[]): this {
      return this;
    }
    generateTexture(..._args: unknown[]): this {
      return this;
    }
  }

  const camera = {
    zoom: 1,
    worldView: { x: 0, y: 0, width: 960, height: 600, right: 960, bottom: 600 },
    setBackgroundColor: (..._args: unknown[]): void => undefined,
    setBounds: (..._args: unknown[]): void => undefined,
    setZoom: (..._args: unknown[]): void => undefined,
    setSize: (..._args: unknown[]): void => undefined,
    centerOn: (..._args: unknown[]): void => undefined,
    shake: (..._args: unknown[]): void => undefined,
    getWorldPoint: (x: number, y: number): { x: number; y: number } => ({ x, y }),
  };

  class SceneStub {
    add = {
      graphics: (..._args: unknown[]): NodeStub => new NodeStub(),
      text: (..._args: unknown[]): NodeStub => new NodeStub(),
      image: (..._args: unknown[]): NodeStub => new NodeStub(),
    };
    make = { graphics: (..._args: unknown[]): NodeStub => new NodeStub() };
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
    cameras = { main: camera };
    events = { once: (..._args: unknown[]): void => undefined };
    textures = { exists: (): boolean => false };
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
import { miniBattleRoyaleGame } from "./index";
import type { MiniBattleRoyaleScene } from "./scene";

function mount(): { shell: GameShell; scene: MiniBattleRoyaleScene } {
  const shell = new GameShell({
    title: miniBattleRoyaleGame.meta.name,
    chips: miniBattleRoyaleGame.meta.hud?.map((chip) => ({
      key: chip.key,
      label: chip.label,
      value: chip.initial,
    })),
    pad: miniBattleRoyaleGame.meta.pad ?? null,
  });
  const game = miniBattleRoyaleGame.create({ shell });
  const scene = game.scenes[0] as MiniBattleRoyaleScene;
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

describe("battle royale scene", () => {
  it("mounts, renders the arena and handles movement keys", () => {
    const { shell, scene } = mount();
    scene.update(0, 16);
    key("KeyW");
    key("Space");
    key("KeyJ");
    key("KeyK");
    key("KeyL");
    key("Digit1");
    key("Digit2");
    key("KeyE");
    scene.update(16, 16);
    expect(shell.root.querySelector("[data-shell-stage]")).not.toBeNull();
    expect(miniBattleRoyaleGame.meta.pixelArt).toBe(true);
    shell.destroy();
  });

  it("aims with the pointer and restarts the match", () => {
    const { shell, scene } = mount();
    const pointer = { x: 600, y: 320 };
    state.pointerHandlers.get("pointerdown")?.(pointer);
    state.pointerHandlers.get("pointermove")?.(pointer);
    scene.update(0, 16);
    state.pointerHandlers.get("pointerup")?.(pointer);
    scene.restartLevel();
    scene.update(16, 16);
    shell.destroy();
  });

  it("opens help, cheats and match info dialogs", () => {
    const { shell, scene } = mount();
    key("KeyH");
    expect(shell.isDialogOpen("help")).toBe(true);
    key("KeyH");
    key("KeyC");
    expect(shell.isDialogOpen("cheats")).toBe(true);
    key("KeyC");
    scene.openInfo();
    expect(shell.isDialogOpen("info")).toBe(true);
    scene.surrender();
    shell.destroy();
  });

  it("pauses and resumes through the shared shell", () => {
    const { shell, scene } = mount();
    scene.setPaused(true);
    scene.update(0, 16);
    scene.setPaused(false);
    scene.update(16, 16);
    expect(shell.isPaused()).toBe(false);
    shell.destroy();
  });
});
