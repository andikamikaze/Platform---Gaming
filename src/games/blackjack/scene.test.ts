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
    destroy(): void {}
    fillCircle(): this {
      return this;
    }
    fillRect(): this {
      return this;
    }
    fillRoundedRect(): this {
      return this;
    }
    fillStyle(): this {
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
    setSize(): this {
      return this;
    }
    setText(): this {
      return this;
    }
    setVisible(): this {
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
      container: () => new Stub(),
      graphics: () => new Stub(),
      text: () => new Stub(),
      tileSprite: () => new Stub(),
      zone: () => new Stub(),
    };
    textures = { exists: () => false, createCanvas: () => null };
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
import { blackjackGame } from "./index";
import type { BlackjackScene } from "./scene";
import type { BlackjackSession } from "./session";

function mount(): { shell: GameShell; scene: BlackjackScene } {
  const shell = new GameShell({
    title: blackjackGame.meta.name,
    chips: blackjackGame.meta.hud?.map((chip) => ({ key: chip.key, label: chip.label, value: chip.initial })),
    pad: blackjackGame.meta.pad ?? null,
  });
  const game = blackjackGame.create({ shell });
  const scene = game.scenes[0] as BlackjackScene;
  scene.create();
  return { shell, scene };
}

function sessionOf(scene: BlackjackScene): BlackjackSession {
  return (scene as unknown as { session: BlackjackSession }).session;
}

/** Run queued engine timers (dealer steps, settle delay) to completion. */
function drain(): void {
  let guard = 0;
  while (state.timers.length && guard < 1000) {
    guard += 1;
    state.timers.shift()?.();
  }
}

function press(key: string, event?: unknown): void {
  state.keyHandlers.get(key)?.(event);
}

describe("blackjack scene rendering", () => {
  it("mounts, renders and reacts to keyboard input without a canvas", () => {
    const { shell, scene } = mount();
    scene.update();

    press("keydown-ONE");
    press("keydown-ONE");
    press("keydown-X");
    press("keydown-TWO");
    press("keydown-SPACE", { preventDefault: () => undefined });
    drain();
    press("keydown-I");
    press("keydown-S");
    drain();
    press("keydown-SPACE", { preventDefault: () => undefined });
    press("keydown-D");
    drain();
    press("keydown-B");
    press("keydown-FOUR");
    scene.update();

    expect(sessionOf(scene).state?.roundsDealt).toBeGreaterThanOrEqual(1);
    scene.setPaused(true);
    scene.setPaused(false);
    scene.restartLevel();
    expect(sessionOf(scene).levelIndex).toBeGreaterThanOrEqual(1);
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

    press("keydown-R");
    expect(sessionOf(scene).levelIndex).toBeGreaterThanOrEqual(1);
    shell.destroy();
  });

  it("re-renders on resize and plays a full level through cheats", () => {
    const { shell, scene } = mount();
    const scale = (scene as unknown as { scale: { width: number; height: number } }).scale;
    scale.width = 420;
    scale.height = 700;
    state.resize?.();
    scene.update();

    const session = sessionOf(scene);
    session.setCheat("rig", true);
    session.placeChip(10);
    session.deal();
    drain();
    expect(session.state?.roundsDealt).toBe(1);

    // Cash cheat keeps the table alive even after the bankroll dips.
    session.addMoney();
    expect(session.state?.player.bank).toBeGreaterThan(0);
    shell.destroy();
  });
});
