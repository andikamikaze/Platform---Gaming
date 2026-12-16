// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from "vitest";

// happy-dom has no canvas, so Phaser is replaced by tiny drawing stubs. This
// exercises create/layout/render/drop/fx and the keyboard wiring without a
// renderer, following the reversi/tetris scene test pattern.
const state = vi.hoisted(() => ({
  pointerHandlers: new Map<string, (...args: unknown[]) => void>(),
  keyHandlers: new Map<string, (event: unknown) => void>(),
}));

vi.mock("phaser", () => {
  class NodeStub {
    alpha = 1;
    add(..._args: unknown[]): this {
      return this;
    }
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
    setShadow(..._args: unknown[]): this {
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
        on: (event: string, handler: (event: unknown) => void, context?: unknown): void => {
          state.keyHandlers.set(event, handler.bind(context));
        },
        off: (..._args: unknown[]): void => undefined,
      },
    };
    cameras = {
      main: {
        setBackgroundColor: (..._args: unknown[]): void => undefined,
        shake: (..._args: unknown[]): void => undefined,
      },
    };
    events = { once: (..._args: unknown[]): void => undefined };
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
import { stackTowerGame } from "./index";
import type { StackTowerScene } from "./scene";

function mount(): { shell: GameShell; scene: StackTowerScene } {
  const shell = new GameShell({
    title: stackTowerGame.meta.name,
    chips: stackTowerGame.meta.hud?.map((chip) => ({
      key: chip.key,
      label: chip.label,
      value: chip.initial,
    })),
    pad: stackTowerGame.meta.pad ?? null,
  });
  const game = stackTowerGame.create({ shell });
  const scene = game.scenes[0] as StackTowerScene;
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

afterEach(() => {
  vi.restoreAllMocks();
});

describe("stack-tower scene", () => {
  it("uses the pixel-art renderer", () => {
    expect(stackTowerGame.meta.pixelArt).toBe(true);
  });

  it("mounts, lays out and renders the tower arena", () => {
    const { shell, scene } = mount();
    scene.update(0);
    scene.update(16);
    expect(shell.root.querySelector("[data-shell-stage]")).not.toBeNull();
    shell.destroy();
  });

  it("drops a block from the board pointer and plays the drop fx", () => {
    vi.spyOn(Math, "random").mockReturnValue(0.1); // the player starts
    const { shell } = mount();
    const pointer = state.pointerHandlers.get("pointerdown");
    expect(pointer).toBeDefined();
    pointer?.({ x: 480, y: 300 });
    shell.destroy();
  });

  it("handles keyboard shortcuts, hints and cheat toggles", () => {
    const { shell, scene } = mount();
    key("KeyH");
    expect(shell.isDialogOpen("help")).toBe(true);
    shell.hideDialog("help");
    key("KeyC");
    expect(shell.isDialogOpen("cheats")).toBe(true);
    shell.hideDialog("cheats");
    scene.hint();
    scene.toggleCheat("guide");
    scene.toggleCheat("guide");
    key("BracketRight");
    key("BracketLeft");
    key("KeyR");
    key("Space");
    scene.setPaused(true);
    scene.update(32);
    scene.setPaused(false);
    scene.update(48);
    shell.destroy();
  });

  it("keeps restart, next level and cheat-win paths working", () => {
    const { shell, scene } = mount();
    scene.cheatWin();
    scene.restartLevel();
    scene.nextLevel();
    scene.goLevel(-1);
    scene.update(64);
    shell.destroy();
  });
});
