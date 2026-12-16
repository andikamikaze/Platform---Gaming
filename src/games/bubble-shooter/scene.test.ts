// @vitest-environment happy-dom
import { describe, expect, it, vi } from "vitest";

// happy-dom has no canvas, so Phaser is replaced by tiny drawing stubs. This
// exercises the scene's create/render/aim/shot/input paths without a renderer.
const state = vi.hoisted(() => ({
  pointerHandlers: new Map<string, (...args: unknown[]) => void>(),
  keyHandlers: new Map<string, (event?: unknown) => void>(),
}));

vi.mock("phaser", () => {
  class NodeStub {
    setOrigin(..._args: unknown[]): this {
      return this;
    }
    setVisible(..._args: unknown[]): this {
      return this;
    }
    setPosition(..._args: unknown[]): this {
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
      tileSprite: (..._args: unknown[]): NodeStub => new NodeStub(),
    };
    textures = { exists: (..._args: unknown[]): boolean => true };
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
    tweens = {
      add: (): { remove: () => void; stop: () => void } => ({
        remove: () => undefined,
        stop: () => undefined,
      }),
      killAll: (..._args: unknown[]): void => undefined,
    };
    time = {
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
import { bubbleShooterGame } from "./index";
import type { BubbleShooterScene } from "./scene";

function mount(): { shell: GameShell; scene: BubbleShooterScene } {
  const shell = new GameShell({
    title: bubbleShooterGame.meta.name,
    chips: bubbleShooterGame.meta.hud?.map((chip) => ({
      key: chip.key,
      label: chip.label,
      value: chip.initial,
    })),
    pad: bubbleShooterGame.meta.pad ?? null,
  });
  const game = bubbleShooterGame.create({ shell });
  const scene = game.scenes[0] as BubbleShooterScene;
  scene.create();
  shell.hideDialog("help");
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

describe("bubble-shooter scene", () => {
  it("creates, renders, toggles cheats and restarts without a canvas", () => {
    const { shell, scene } = mount();
    expect(bubbleShooterGame.meta.pixelArt).toBe(true);

    scene.update(0);
    scene.hint();
    scene.toggleCheat("trace");
    scene.toggleCheat("wild");
    scene.toggleCheat("freeze");
    scene.toggleCheat("freeze");
    scene.toggleCheat("wild");
    scene.toggleCheat("trace");
    scene.cheatScore();
    scene.cheatClearRow();
    scene.restartLevel();
    scene.nextLevel();
    scene.setPaused(true);
    scene.setPaused(false);
    scene.update(16);

    shell.destroy();
  });

  it("routes pointer and keyboard input into shots", () => {
    const { shell, scene } = mount();
    const pointer = { x: 480, y: 280 };
    state.pointerHandlers.get("pointermove")?.(pointer);
    state.pointerHandlers.get("pointerdown")?.(pointer);
    state.pointerHandlers.get("pointerup")?.(pointer);
    scene.restartLevel();

    key("ArrowLeft");
    key("ArrowRight");
    key("Space");
    scene.restartLevel();

    key("KeyH");
    expect(shell.isDialogOpen("help")).toBe(true);
    key("KeyH");
    expect(shell.isDialogOpen("help")).toBe(false);

    key("KeyC");
    expect(shell.isDialogOpen("cheats")).toBe(true);
    key("KeyC");
    expect(shell.isDialogOpen("cheats")).toBe(false);

    key("KeyK");
    scene.update(32);

    shell.destroy();
  });
});
