// @vitest-environment happy-dom
import { beforeEach, describe, expect, it, vi } from "vitest";

// happy-dom has no canvas, so Phaser is replaced by tiny drawing stubs. This
// exercises the scene's mount, layout, render, input and dialog code paths
// without a renderer, covering the #/play/stickman-shooter wiring.
const state = vi.hoisted(() => ({
  pointerHandlers: new Map<string, (...args: unknown[]) => void>(),
  keyHandlers: new Map<string, (event?: unknown) => void>(),
}));

vi.mock("phaser", () => {
  class CanvasTextureStub {
    key = "stickman-shooter-desk";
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
    setStyle(..._args: unknown[]): this {
      return this;
    }
    setFontSize(..._args: unknown[]): this {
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
      mouse: { disableContextMenu: (..._args: unknown[]): void => undefined },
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
import { stickmanShooterGame } from "./index";
import type { StickmanShooterScene } from "./scene";

function mount(): { shell: GameShell; scene: StickmanShooterScene } {
  const shell = new GameShell({
    title: stickmanShooterGame.meta.name,
    chips: stickmanShooterGame.meta.hud?.map((chip) => ({
      key: chip.key,
      label: chip.label,
      value: chip.initial,
    })),
    pad: stickmanShooterGame.meta.pad ?? null,
  });
  const game = stickmanShooterGame.create({ shell });
  const scene = game.scenes[0] as StickmanShooterScene;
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

function pointer(event: string): void {
  state.pointerHandlers.get(event)?.({
    x: 480,
    y: 300,
    isDown: event === "pointerdown",
    wasTouch: false,
  });
}

function tick(scene: StickmanShooterScene, frames: number): void {
  for (let i = 0; i < frames; i += 1) scene.update(i * 16, 16);
}

describe("stickman-shooter scene", () => {
  beforeEach(() => localStorage.clear());

  it("mounts the play route pieces and starts a duel", () => {
    const { shell, scene } = mount();
    expect(stickmanShooterGame.meta.pixelArt).toBe(true);
    expect(scene.menuData().actions.some((action) => action.id === "start")).toBe(true);
    scene.menuData().actions.find((action) => action.id === "start")?.onSelect?.();
    tick(scene, 200);
    expect(scene.session.state.phase).not.toBe("lobby");
    expect(scene.session.state.arena.crates.length).toBeGreaterThan(0);
    expect(shell.root.querySelector("[data-shell-stage]")).not.toBeNull();
    expect(shell.root.querySelector("[data-control='fire']")).not.toBeNull();
    expect(shell.root.querySelector("[data-control='prone']")).not.toBeNull();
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

  it("routes pointer aim, pause, pad toggle and level loading", () => {
    const { shell, scene } = mount();
    pointer("pointerdown");
    tick(scene, 20);
    pointer("pointerdown");
    pointer("pointermove");
    pointer("pointerup");
    scene.setPaused(true);
    scene.setPaused(false);
    scene.togglePad();
    scene.toggleHint();
    scene.loadLevel(5);
    tick(scene, 10);
    expect(scene.session.levelIndex).toBe(5);
    expect(scene.session.state.phase).not.toBe("matchEnd");
    shell.destroy();
  });

  it("handles stance, grenade, dash, mute and reduced-fx keys", () => {
    const { shell, scene } = mount();
    scene.menuData().actions.find((action) => action.id === "start")?.onSelect?.();
    tick(scene, 200);
    for (const code of ["KeyX", "KeyG", "ShiftLeft", "KeyM", "KeyK", "KeyS"]) key(code);
    tick(scene, 30);
    expect(scene.session.state.phase).not.toBe("lobby");
    expect(shell.root.querySelector("[data-control='grenade']")).not.toBeNull();
    expect(shell.root.querySelector("[data-control='dash']")).not.toBeNull();
    shell.destroy();
  });
});
