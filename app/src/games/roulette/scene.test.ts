// @vitest-environment happy-dom
import { describe, expect, it, vi } from "vitest";

// happy-dom has no canvas, so Phaser is replaced by tiny drawing stubs. This
// exercises layout, render and input code paths without a renderer.
const state = vi.hoisted(() => ({
  keyHandlers: new Map<string, (event?: unknown) => void>(),
  resize: null as null | (() => void),
  timers: [] as Array<() => void>,
}));

vi.mock("phaser", () => {
  class Stub {
    add(): this {
      return this;
    }
    beginPath(): this {
      return this;
    }
    closePath(): this {
      return this;
    }
    destroy(): void {}
    fillCircle(): this {
      return this;
    }
    fillPath(): this {
      return this;
    }
    fillRoundedRect(): this {
      return this;
    }
    fillStyle(): this {
      return this;
    }
    fillTriangle(): this {
      return this;
    }
    lineBetween(): this {
      return this;
    }
    lineStyle(): this {
      return this;
    }
    on(): this {
      return this;
    }
    removeAll(): this {
      return this;
    }
    setAlpha(): this {
      return this;
    }
    setAngle(): this {
      return this;
    }
    setDepth(): this {
      return this;
    }
    setInteractive(): this {
      return this;
    }
    setOrigin(): this {
      return this;
    }
    setPosition(): this {
      return this;
    }
    setStrokeStyle(): this {
      return this;
    }
    setText(): this {
      return this;
    }
    setVisible(): this {
      return this;
    }
    slice(): this {
      return this;
    }
    strokeCircle(): this {
      return this;
    }
    strokeRoundedRect(): this {
      return this;
    }
  }

  class Scene {
    add = {
      circle: () => new Stub(),
      container: () => new Stub(),
      graphics: () => new Stub(),
      text: () => new Stub(),
      zone: () => new Stub(),
    };
    scale = {
      width: 960,
      height: 600,
      on: (_event: string, handler: () => void) => {
        state.resize = handler;
      },
      off: () => undefined,
    };
    input = {
      keyboard: {
        on: (event: string, handler: (native?: unknown) => void) => {
          state.keyHandlers.set(event, handler);
        },
        removeAllListeners: () => undefined,
      },
      mouse: { disableContextMenu: () => undefined },
      on: () => undefined,
    };
    cameras = { main: { setBackgroundColor: () => undefined } };
    events = { once: () => undefined };
    time = {
      delayedCall: (_ms: number, fn: () => void) => {
        state.timers.push(fn);
        return { remove: () => undefined };
      },
    };
    scene = { pause: () => undefined, resume: () => undefined };
  }

  return { default: { Scene, Scenes: { Events: { SHUTDOWN: "shutdown" } } } };
});

import { GameShell } from "../../shell/GameShell";
import { rouletteGame } from "./index";
import type { RouletteScene } from "./scene";
import type { RouletteSession } from "./session";

function mount(): { shell: GameShell; scene: RouletteScene } {
  const shell = new GameShell({
    title: rouletteGame.meta.name,
    chips: rouletteGame.meta.hud?.map((chip) => ({ key: chip.key, label: chip.label, value: chip.initial })),
    pad: rouletteGame.meta.pad ?? null,
  });
  const game = rouletteGame.create({ shell });
  const scene = game.scenes[0] as RouletteScene;
  scene.create();
  return { shell, scene };
}

function sessionOf(scene: RouletteScene): RouletteSession {
  return (scene as unknown as { session: RouletteSession }).session;
}

function press(key: string, event?: unknown): void {
  state.keyHandlers.get(key)?.(event);
}

describe("roulette scene rendering", () => {
  it("mounts, renders and reacts to keyboard input without a canvas", () => {
    const { shell, scene } = mount();
    scene.update(0, 16);

    press("keydown-ONE");
    press("keydown-LEFT");
    press("keydown-UP");
    press("keydown-RIGHT");
    press("keydown-DOWN");

    const session = sessionOf(scene);
    session.cheat("turn");
    press("keydown-Q"); // red
    expect(session.tableTotal()).toBeGreaterThan(0);
    press("keydown-SPACE", { preventDefault: () => undefined });
    expect(session.state?.phase).toBe("spinning");
    expect(state.timers.length).toBeGreaterThan(0);
    let guard = 0;
    while (state.timers.length && session.state?.phase === "spinning" && guard < 20) {
      guard += 1;
      state.timers.shift()?.();
    }
    const mySeat = session.mySeat();
    expect(session.state?.spins[mySeat] ?? 0).toBeGreaterThanOrEqual(1);

    scene.update(0, 16);
    scene.setPaused(true);
    scene.setPaused(false);
    scene.restartLevel();
    expect(session.levelIndex).toBeGreaterThanOrEqual(1);
    shell.destroy();
  });

  it("keeps help, cheats and pause in the shared shell", () => {
    const { shell, scene } = mount();
    press("keydown-H");
    expect(shell.isDialogOpen("help")).toBe(true);
    press("keydown-H");
    expect(shell.isDialogOpen("help")).toBe(false);

    press("keydown-C");
    expect(shell.isDialogOpen("cheats")).toBe(true);
    press("keydown-C");
    expect(shell.isDialogOpen("cheats")).toBe(false);

    shell.setPaused(true);
    expect(shell.isPaused()).toBe(true);
    shell.setPaused(false);
    expect(shell.isPaused()).toBe(false);

    press("keydown-R");
    expect(sessionOf(scene).levelIndex).toBeGreaterThanOrEqual(1);
    shell.destroy();
  });

  it("re-renders on resize and exposes the cheat bridge", () => {
    const { shell, scene } = mount();
    const scale = (scene as unknown as { scale: { width: number; height: number } }).scale;
    scale.width = 380;
    scale.height = 700;
    state.resize?.();
    scene.update(0, 16);

    expect(scene.peekEnabled).toBe(false);
    expect(scene.togglePeek()).toBe(true);
    expect(scene.nextNumberText()).toMatch(/\d+ \((red|black|green)\)/);
    scene.togglePeek();

    const session = sessionOf(scene);
    const before = session.bank();
    scene.cheat("cash");
    expect(session.bank()).toBe(before + 100);
    expect(scene.cheated).toBe(true);

    scene.cheat("near");
    expect(session.bank()).toBeGreaterThanOrEqual(session.level.target - 25);
    shell.destroy();
  });
});
