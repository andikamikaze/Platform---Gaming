// @vitest-environment happy-dom
import { describe, expect, it, vi } from "vitest";

// happy-dom has no canvas, so Phaser is replaced by tiny drawing stubs. This
// exercises layout/render/input code paths without a renderer.
const state = vi.hoisted(() => ({
  keyHandlers: new Map<string, (event?: unknown) => void>(),
  zoneHandlers: [] as Array<() => void>,
  shutdown: null as null | (() => void),
  pauses: 0,
}));

vi.mock("phaser", () => {
  class Stub {
    height = 12;
    add(): this {
      return this;
    }
    destroy(): void {}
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
    on(event: string, handler: () => void): this {
      if (event === "pointerdown") state.zoneHandlers.push(handler);
      return this;
    }
    removeAll(): this {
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
    setScale(): this {
      return this;
    }
    setSize(): this {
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
    textures = {
      exists: () => false,
      createCanvas: () => ({
        context: { fillStyle: "", fillRect: () => undefined },
        refresh: () => undefined,
      }),
    };
    scale = { width: 960, height: 600, on: () => undefined, off: () => undefined };
    input = {
      keyboard: {
        on: (event: string, handler: (event?: unknown) => void) => {
          state.keyHandlers.set(event, handler);
        },
        addCapture: () => undefined,
        removeAllListeners: () => undefined,
      },
    };
    cameras = { main: { setBackgroundColor: () => undefined } };
    events = {
      once: (_event: string, callback: () => void) => {
        state.shutdown = callback;
      },
    };
    time = { delayedCall: () => ({ remove: () => undefined }) };
    scene = {
      pause: () => {
        state.pauses += 1;
      },
      resume: () => {
        state.pauses -= 1;
      },
    };
  }

  return { default: { Scene, Scenes: { Events: { SHUTDOWN: "shutdown" } } } };
});

import { GameShell } from "../../shell/GameShell";
import { militaryEmpireTycoonGame } from "./index";
import type { MilitaryEmpireScene } from "./scene";
import type { MilitarySession } from "./session";

function mount(): { shell: GameShell; scene: MilitaryEmpireScene } {
  const shell = new GameShell({
    title: militaryEmpireTycoonGame.meta.name,
    chips: militaryEmpireTycoonGame.meta.hud?.map((chip) => ({
      key: chip.key,
      label: chip.label,
      value: chip.initial,
    })),
    pad: militaryEmpireTycoonGame.meta.pad ?? null,
  });
  const game = militaryEmpireTycoonGame.create({ shell });
  const scene = game.scenes[0] as MilitaryEmpireScene;
  scene.create();
  return { shell, scene };
}

function sessionOf(scene: MilitaryEmpireScene): MilitarySession {
  return (scene as unknown as { session: MilitarySession }).session;
}

describe("military-empire-tycoon scene", () => {
  it("mounts, renders and reacts to keyboard, pointer and the clock", () => {
    const { shell, scene } = mount();
    const session = sessionOf(scene);
    const timeBefore = session.state.timeLeft;

    scene.update(0, 1000);
    expect(session.state.timeLeft).toBe(timeBefore - 1);

    state.zoneHandlers.length = 0;
    scene.restartLevel();
    // Each render emits zones in order: HQ, mine, refinery, barracks, training, tax.
    const mineZone = state.zoneHandlers.at(-5);
    mineZone?.();
    expect(session.state.buildings.mine).toBe(1);

    for (const event of ["keydown-T", "keydown-LEFT", "keydown-ENTER", "keydown-RIGHT", "keydown-DOWN"]) {
      state.keyHandlers.get(event)?.({ preventDefault: () => undefined });
    }
    state.keyHandlers.get("keydown-ENTER")?.({ preventDefault: () => undefined });

    scene.setPaused(true);
    expect(state.pauses).toBe(1);
    scene.setPaused(false);
    expect(state.pauses).toBe(0);

    state.shutdown?.();
    shell.destroy();
  });

  it("renders the compact layout and finishes a level through the win cheat", () => {
    const { shell, scene } = mount();
    const scale = (scene as unknown as { scale: { width: number; height: number } }).scale;
    scale.width = 420;
    scale.height = 700;
    scene.restartLevel();

    scene.cheat("win");
    expect(shell.isDialogOpen("result")).toBe(true);
    expect(sessionOf(scene).state.over).toBe(true);
    expect(sessionOf(scene).state.won).toBe(true);

    scene.nextLevel();
    expect(shell.isDialogOpen("result")).toBe(false);
    expect(sessionOf(scene).levelIndex).toBeGreaterThanOrEqual(2);
    shell.destroy();
  });

  it("applies the remaining cheats without advancing the clock", () => {
    const { shell, scene } = mount();
    const session = sessionOf(scene);
    const elapsed = session.state.elapsed;
    const money = session.state.resources.money;
    scene.cheat("money");
    expect(session.state.resources.money).toBe(money + 500);
    scene.cheat("time");
    expect(session.state.bonusTime).toBe(30);
    scene.cheat("freeze");
    expect(session.state.freeze).toBe(true);
    scene.update(0, 2000);
    expect(session.state.elapsed).toBe(elapsed);
    expect(session.state.cheated).toBe(true);
    shell.destroy();
  });
});
