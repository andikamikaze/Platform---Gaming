// @vitest-environment happy-dom
import { beforeEach, describe, expect, it, vi } from "vitest";

// happy-dom has no canvas, so Phaser is replaced by tiny drawing stubs. This
// exercises the scene's mount, layout, render and dialog code paths without a
// renderer, covering the #/play/tank-battle wiring.
vi.mock("phaser", () => {
  const methods = [
    "clear",
    "fillStyle",
    "fillRect",
    "fillCircle",
    "lineStyle",
    "lineBetween",
    "strokeRect",
    "strokeCircle",
    "setOrigin",
    "setAlpha",
    "setText",
    "setPosition",
    "setVisible",
  ] as const;

  class Stub {
    [key: string]: unknown;
    constructor() {
      for (const name of methods) this[name] = () => this;
    }
  }

  class Scene {
    add = { graphics: () => new Stub(), text: () => new Stub() };
    scale = { width: 960, height: 540, on: () => undefined, off: () => undefined };
    input = {
      on: () => undefined,
      off: () => undefined,
      keyboard: { on: () => undefined, off: () => undefined },
      mouse: { disableContextMenu: () => undefined },
    };
    cameras = { main: { setBackgroundColor: () => undefined } };
    events = { once: () => undefined };
    scene = { pause: () => undefined, resume: () => undefined };
  }

  return {
    default: {
      Scene,
      Scenes: { Events: { SHUTDOWN: "shutdown" } },
    },
  };
});

import { GameShell } from "../../shell/GameShell";
import { tankBattleGame } from "./index";
import type { TankBattleScene } from "./scene";

function mount(): {
  shell: GameShell;
  scene: TankBattleScene;
  game: ReturnType<typeof tankBattleGame.create>;
} {
  const shell = new GameShell({
    title: tankBattleGame.meta.name,
    chips: tankBattleGame.meta.hud?.map((chip) => ({
      key: chip.key,
      label: chip.label,
      value: chip.initial,
    })),
    pad: tankBattleGame.meta.pad ?? null,
  });
  const game = tankBattleGame.create({ shell });
  const scene = game.scenes[0] as TankBattleScene;
  scene.create();
  return { shell, scene, game };
}

function tick(scene: TankBattleScene, frames: number): void {
  for (let step = 0; step < frames; step += 1) scene.update(step * 16, 16);
}

describe("tank-battle scene", () => {
  beforeEach(() => localStorage.clear());

  it("mounts, ticks and renders without a canvas", () => {
    const { shell, scene, game } = mount();
    tick(scene, 180);
    expect(scene.session.state.tanks).toHaveLength(2);
    expect(shell.root.querySelectorAll(".shell-chip b").length).toBeGreaterThan(0);
    expect(shell.root.querySelector("[data-shell-stage]")).not.toBeNull();

    game.help?.();
    expect(shell.isDialogOpen("help")).toBe(true);
    game.cheats?.();
    expect(shell.isDialogOpen("cheats")).toBe(true);
    game.pause?.(true);
    game.pause?.(false);
    game.restart?.();
    expect(shell.isDialogOpen("result")).toBe(false);
    shell.destroy();
  });

  it("opens the result dialog when the battle ends and retries", () => {
    const { shell, scene } = mount();
    const state = scene.session.state;
    state.phase = "over";
    state.winner = 0;
    scene.session.apply({ type: "end" }, 0);
    expect(shell.isDialogOpen("result")).toBe(true);

    const retry = [...shell.root.querySelectorAll("button")].find(
      (node) => node.textContent?.trim() === "Retry level",
    );
    expect(retry).toBeDefined();
    retry?.click();
    expect(shell.isDialogOpen("result")).toBe(false);
    shell.destroy();
  });

  it("keeps the hint, cheat and pad toggles working", () => {
    const { shell, scene } = mount();
    scene.hint();
    expect(scene.session.hintOn).toBe(true);
    expect(scene.session.toggleCheat("god")).toBe(true);
    expect(scene.session.toggleCheat("god")).toBe(false);
    scene.session.fireCurrent();
    tick(scene, 30);
    shell.destroy();
  });
});
