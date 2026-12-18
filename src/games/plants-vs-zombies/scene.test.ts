// @vitest-environment happy-dom
import { describe, expect, it, vi } from "vitest";

// happy-dom has no canvas, so Phaser is replaced by tiny drawing stubs. This
// exercises create/layout/render/input/dialog code paths without a renderer.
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
    setFontSize(..._args: unknown[]): this {
      return this;
    }
    setColor(..._args: unknown[]): this {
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
        removeAllListeners: (): void => undefined,
      },
      mouse: { disableContextMenu: (): void => undefined },
    };
    cameras = { main: new CameraStub() };
    events = { once: (..._args: unknown[]): void => undefined };
  }

  return {
    default: {
      Scene: SceneStub,
      Scenes: { Events: { SHUTDOWN: "shutdown" } },
    },
  };
});

import { GameShell } from "../../shell/GameShell";
import { plantsVsZombiesGame } from "./index";
import type { PlantsVsZombiesScene } from "./scene";

function mount(): {
  shell: GameShell;
  scene: PlantsVsZombiesScene;
  game: ReturnType<typeof plantsVsZombiesGame.create>;
} {
  localStorage.clear();
  const shell = new GameShell({
    title: plantsVsZombiesGame.meta.name,
    chips: plantsVsZombiesGame.meta.hud?.map((chip) => ({
      key: chip.key,
      label: chip.label,
      value: chip.initial,
    })),
    pad: plantsVsZombiesGame.meta.pad ?? null,
  });
  const game = plantsVsZombiesGame.create({ shell });
  const scene = game.scenes[0] as PlantsVsZombiesScene;
  scene.create();
  return { shell, scene, game };
}

function press(key: string, extra: Record<string, unknown> = {}): void {
  state.keyHandlers.get("keydown")?.({ key, preventDefault: () => undefined, ...extra });
}

type SessionView = {
  state: {
    phase: string;
    winner: string | null;
    plants: { kind: string }[];
    res: { plants: number };
    lanes: number;
  };
  cheat(kind: string): void;
};

function sessionOf(scene: PlantsVsZombiesScene): SessionView {
  return (scene as unknown as { session: SessionView }).session;
}

describe("plants-vs-zombies scene", () => {
  it("mounts, renders, updates and pauses without a renderer", () => {
    const { shell, scene } = mount();
    // First run opens the menu, then the help dialog on top.
    expect(shell.isDialogOpen("menu")).toBe(true);
    expect(shell.isDialogOpen("help")).toBe(true);
    shell.hideDialog("help");
    shell.hideDialog("menu");
    scene.update(0, 16);
    scene.setPaused(true);
    scene.update(16, 16);
    scene.setPaused(false);
    scene.update(32, 16);
    scene.restartLevel();
    scene.nextLevel();
    expect(shell.isDialogOpen("result")).toBe(false);
    shell.destroy();
  });

  it("handles keyboard shortcuts and card selection", () => {
    const { shell, scene } = mount();
    shell.hideDialog("help");
    shell.hideDialog("menu");
    press("h");
    expect(shell.isDialogOpen("help")).toBe(true);
    press("h");
    expect(shell.isDialogOpen("help")).toBe(false);
    press("c");
    expect(shell.isDialogOpen("cheats")).toBe(true);
    shell.hideDialog("cheats");
    press("2");
    press("ArrowRight");
    press("ArrowDown");
    press(" ");
    press("q");
    press("e");
    press("r");
    scene.update(0, 16);
    shell.destroy();
  });

  it("places plants from pointer input", () => {
    const { shell, scene } = mount();
    shell.hideDialog("help");
    shell.hideDialog("menu");
    const session = sessionOf(scene);
    expect(session.state.plants).toHaveLength(0);
    const down = state.pointerHandlers.get("pointerdown");
    // Card row sits under the board; click the first card, then a garden tile.
    down?.({ x: 40, y: 270 });
    down?.({ x: 312, y: 193 });
    expect(session.state.plants).toHaveLength(1);
    expect(session.state.res.plants).toBeLessThan(150);
    shell.destroy();
  });

  it("opens the result dialog after an instant win and restarts", () => {
    const { shell, scene } = mount();
    shell.hideDialog("help");
    shell.hideDialog("menu");
    sessionOf(scene).cheat("win");
    expect(shell.isDialogOpen("result")).toBe(true);
    scene.restartLevel();
    expect(shell.isDialogOpen("result")).toBe(false);
    shell.destroy();
  });

  it("opens help and cheats through the GameInstance hooks", () => {
    const { shell, game } = mount();
    game.help?.();
    expect(shell.isDialogOpen("help")).toBe(true);
    game.cheats?.();
    expect(shell.isDialogOpen("cheats")).toBe(true);
    game.pause?.(true);
    game.pause?.(false);
    game.restart?.();
    shell.destroy();
  });
});
