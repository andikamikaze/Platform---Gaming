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
    setOrigin(..._args: unknown[]): this {
      return this;
    }
    setVisible(...args: unknown[]): this {
      this.visible = Boolean(args[0]);
      return this;
    }
    setPosition(..._args: unknown[]): this {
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
    moveTo(..._args: unknown[]): this {
      return this;
    }
    lineTo(..._args: unknown[]): this {
      return this;
    }
    strokePath(..._args: unknown[]): this {
      return this;
    }
    beginPath(..._args: unknown[]): this {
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
    strokeCircle(..._args: unknown[]): this {
      return this;
    }
    fillCircle(..._args: unknown[]): this {
      return this;
    }
    fillTriangle(..._args: unknown[]): this {
      return this;
    }
    lineBetween(..._args: unknown[]): this {
      return this;
    }
  }

  class CameraStub {
    setBackgroundColor(..._args: unknown[]): this {
      return this;
    }
  }

  class SceneStub {
    add = {
      graphics: (..._args: unknown[]): NodeStub => new NodeStub(),
      text: (..._args: unknown[]): NodeStub => new NodeStub(),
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
        addCapture: (..._args: unknown[]): void => undefined,
        removeAllListeners: (): void => undefined,
      },
      mouse: { disableContextMenu: (): void => undefined },
    };
    cameras = { main: new CameraStub() };
    events = { once: (..._args: unknown[]): void => undefined };
    time = { now: 0 };
  }

  return {
    default: {
      Scene: SceneStub,
      Scenes: { Events: { SHUTDOWN: "shutdown" } },
    },
  };
});

import { GameShell } from "../../shell/GameShell";
import { towerGuardGame } from "./index";
import type { TowerGuardScene } from "./scene";

function mount(): { shell: GameShell; scene: TowerGuardScene } {
  localStorage.clear();
  const shell = new GameShell({
    title: towerGuardGame.meta.name,
    chips: towerGuardGame.meta.hud?.map((chip) => ({
      key: chip.key,
      label: chip.label,
      value: chip.initial,
    })),
    pad: towerGuardGame.meta.pad ?? null,
  });
  const game = towerGuardGame.create({ shell });
  const scene = game.scenes[0] as TowerGuardScene;
  scene.create();
  return { shell, scene };
}

function press(code: string): void {
  state.keyHandlers.get(code)?.();
}

describe("tower-guard scene", () => {
  it("mounts, renders, updates and pauses without a renderer", () => {
    const { shell, scene } = mount();
    // First run opens the help dialog.
    expect(shell.isDialogOpen("help")).toBe(true);
    shell.hideDialog("help");
    scene.update(0, 16);
    scene.setPaused(true);
    scene.update(16, 16);
    scene.setPaused(false);
    scene.update(32, 16);
    scene.restartLevel();
    scene.nextLevel();
    scene.previousLevel();
    expect(shell.isDialogOpen("result")).toBe(false);
    shell.destroy();
  });

  it("handles keyboard shortcuts", () => {
    const { shell, scene } = mount();
    shell.hideDialog("help");
    press("keydown-H");
    expect(shell.isDialogOpen("help")).toBe(true);
    press("keydown-H"); // blocked while the dialog is open
    shell.hideDialog("help");
    press("keydown-C");
    expect(shell.isDialogOpen("cheats")).toBe(true);
    shell.hideDialog("cheats");
    press("keydown-ONE");
    press("keydown-TWO");
    press("keydown-THREE");
    press("keydown-X");
    press("keydown-RIGHT");
    press("keydown-DOWN");
    press("keydown-SPACE");
    press("keydown-ENTER");
    press("keydown-F");
    press("keydown-I");
    press("keydown-R");
    scene.update(0, 16);
    shell.destroy();
  });

  it("handles pointer input on the map and the toolbar", () => {
    const { shell, scene } = mount();
    shell.hideDialog("help");
    const move = state.pointerHandlers.get("pointermove");
    const down = state.pointerHandlers.get("pointerdown");
    move?.({ x: 480, y: 300 });
    down?.({ x: 480, y: 300, rightButtonDown: () => false });
    down?.({ x: 480, y: 300, rightButtonDown: () => true });
    // Toolbar sits below the board: click every button.
    for (let index = 0; index < 7; index += 1) {
      down?.({ x: 140 + index * 90, y: 500, rightButtonDown: () => false });
    }
    scene.update(0, 16);
    shell.destroy();
  });

  it("opens help and cheats through the GameInstance hooks", () => {
    const { shell } = mount();
    const game = towerGuardGame.create({ shell });
    game.help?.();
    expect(shell.isDialogOpen("help")).toBe(true);
    game.cheats?.();
    expect(shell.isDialogOpen("cheats")).toBe(true);
    shell.destroy();
  });

  it("shows the result dialog when the match is over and advances", () => {
    const { shell, scene } = mount();
    shell.hideDialog("help");
    const session = (scene as unknown as { session: { state: { over: boolean; won: boolean; lives: number } } })
      .session;
    session.state.lives = 0;
    session.state.over = true;
    session.state.won = false;
    scene.update(0, 16);
    expect(shell.isDialogOpen("result")).toBe(true);
    scene.nextLevel();
    expect(shell.isDialogOpen("result")).toBe(false);
    shell.destroy();
  });
});
