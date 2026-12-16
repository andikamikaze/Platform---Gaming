// @vitest-environment happy-dom
import { describe, expect, it, vi } from "vitest";

// happy-dom has no canvas, so Phaser is replaced by tiny drawing stubs. This
// exercises layout, render and input paths without a renderer.
const state = vi.hoisted(() => ({
  keyHandlers: new Map<string, (event?: unknown) => void>(),
  zoneHandlers: [] as Array<(pointer?: unknown) => void>,
  texts: [] as string[],
  shutdown: null as null | (() => void),
  pauses: 0,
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
    on(event: string, handler: (pointer?: unknown) => void): this {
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
    strokeCircle(): this {
      return this;
    }
    strokeRoundedRect(): this {
      return this;
    }
  }

  class TileSprite extends Stub {
    setDepth(): this {
      return this;
    }
    setSize(): this {
      return this;
    }
  }

  class Scene {
    add = {
      container: () => new Stub(),
      graphics: () => new Stub(),
      text: (_x: number, _y: number, value: string) => {
        state.texts.push(value);
        return new Stub();
      },
      tileSprite: () => new TileSprite(),
      zone: () => new Stub(),
    };
    textures = {
      exists: () => false,
      createCanvas: () => ({
        context: { fillStyle: "", fillRect: () => undefined },
        refresh: () => undefined,
      }),
    };
    scale = { width: 960, height: 540, on: () => undefined, off: () => undefined };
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
import { mafiaEmpireGame } from "./index";
import type { MafiaEmpireScene } from "./scene";
import type { MafiaSession } from "./session";

function mount(): { shell: GameShell; scene: MafiaEmpireScene } {
  const shell = new GameShell({
    title: mafiaEmpireGame.meta.name,
    chips: mafiaEmpireGame.meta.hud?.map((chip) => ({
      key: chip.key,
      label: chip.label,
      value: chip.initial,
    })),
    pad: mafiaEmpireGame.meta.pad ?? null,
  });
  const game = mafiaEmpireGame.create({ shell });
  const scene = game.scenes[0] as MafiaEmpireScene;
  scene.create();
  return { shell, scene };
}

function sessionOf(scene: MafiaEmpireScene): MafiaSession {
  return (scene as unknown as { session: MafiaSession }).session;
}

describe("mafia-empire scene", () => {
  it("mounts, ticks and reacts to keyboard, pointer and pad input", () => {
    const { shell, scene } = mount();
    expect(mafiaEmpireGame.meta.id).toBe("mafia-empire");
    expect(mafiaEmpireGame.meta.category).toBe("strategy");
    expect(mafiaEmpireGame.meta.layouts).toEqual(["single"]);
    expect(mafiaEmpireGame.meta.maxPlayers).toBe(1);
    expect(mafiaEmpireGame.meta.pad?.dpad).toBe(false);
    expect(mafiaEmpireGame.meta.pad?.actions?.map((action) => action.id)).toEqual([
      "extort",
      "recruit",
      "bribe",
      "weapons",
      "laundering",
      "expand",
      "hint",
    ]);
    expect(shell.root.querySelectorAll(".shell-chip")).toHaveLength(9);
    expect(shell.root.querySelectorAll(".shell-stick")).toHaveLength(0);

    for (let frame = 0; frame < 70; frame += 1) scene.update(frame * 16, 16);
    expect(sessionOf(scene).remainingSec).toBeLessThan(sessionOf(scene).level.timeLimitSec);

    for (const event of [
      "keydown-ONE",
      "keydown-TWO",
      "keydown-THREE",
      "keydown-FOUR",
      "keydown-FIVE",
      "keydown-SIX",
      "keydown-SPACE",
      "keydown-I",
    ]) {
      state.keyHandlers.get(event)?.({ preventDefault: () => undefined });
    }

    state.keyHandlers.get("keydown-H")?.();
    expect(shell.isDialogOpen("help")).toBe(true);
    shell.hideDialog("help");

    state.keyHandlers.get("keydown-C")?.();
    expect(shell.isDialogOpen("cheats")).toBe(true);
    shell.hideDialog("cheats");

    const extortButton = shell.root.querySelector<HTMLButtonElement>('[data-control="extort"]');
    expect(extortButton).not.toBeNull();
    extortButton?.dispatchEvent(new Event("pointerdown"));
    scene.update(2000, 16);
    extortButton?.dispatchEvent(new Event("pointerup"));

    const firstAction = state.zoneHandlers[0];
    firstAction?.();

    scene.setPaused(true);
    expect(state.pauses).toBe(1);
    scene.setPaused(false);
    expect(state.pauses).toBe(0);

    state.keyHandlers.get("keydown-R")?.();
    expect(sessionOf(scene).levelIndex).toBeGreaterThanOrEqual(1);

    state.shutdown?.();
    shell.destroy();
  });

  it("renders the compact layout and finishes a level through cheats", () => {
    const { shell, scene } = mount();
    const scale = (scene as unknown as { scale: { width: number; height: number } }).scale;
    scale.width = 420;
    scale.height = 700;
    scene.restartLevel();

    scene.cheat("money");
    scene.cheat("time");
    scene.cheat("win");
    expect(shell.isDialogOpen("result")).toBe(true);
    const cheated = sessionOf(scene);
    expect(cheated.over).toBe(true);
    expect(cheated.won).toBe(true);
    expect(cheated.cheated).toBe(true);

    scene.nextLevel();
    expect(sessionOf(scene).levelIndex).toBe(1);

    scene.restartLevel();
    const session = sessionOf(scene);
    session.state.money = session.level.targetMoney;
    scene.perform("extort");
    expect(session.won).toBe(true);
    expect(session.cheated).toBe(false);
    expect(shell.isDialogOpen("result")).toBe(true);

    scene.nextLevel();
    expect(shell.isDialogOpen("result")).toBe(false);
    expect(sessionOf(scene).levelIndex).toBe(2);
    shell.destroy();
  });

  it("stamps owned rackets with safehouses and leaves the rest as plots", () => {
    const { shell, scene } = mount();
    expect(mafiaEmpireGame.meta.pixelArt).toBe(true);
    const session = sessionOf(scene);
    session.state.territories = 3;
    session.state.rank = "Keluarga Mafia";
    state.texts.length = 0;
    (scene as unknown as { renderAll: () => void }).renderAll();
    expect(state.texts.filter((value) => value === "AMAN")).toHaveLength(3);
    expect(state.texts.filter((value) => value === "KOSONG")).toHaveLength(7);
    expect(state.texts).toContain("Keluarga Mafia · 3/10 · HARI 1");
    shell.destroy();
  });
});
