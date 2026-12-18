// @vitest-environment happy-dom
import { beforeEach, describe, expect, it, vi } from "vitest";

// happy-dom has no canvas, so Phaser is replaced by tiny drawing stubs. This
// exercises the scene's mount, layout, render and dialog code paths without a
// renderer, covering the #/play/tank-combat wiring.
vi.mock("phaser", () => {
  const methods = [
    "clear",
    "fillGradientStyle",
    "fillStyle",
    "fillRect",
    "fillCircle",
    "fillRoundedRect",
    "strokeRoundedRect",
    "lineStyle",
    "lineBetween",
    "strokeRect",
    "strokeCircle",
    "beginPath",
    "moveTo",
    "lineTo",
    "closePath",
    "fillPath",
    "strokePath",
    "setOrigin",
    "setAlpha",
    "setText",
    "setPosition",
    "setFontSize",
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
import { tankCombatGame } from "./index";
import type { TankCombatScene } from "./scene";

function mount(): {
  shell: GameShell;
  scene: TankCombatScene;
  game: ReturnType<typeof tankCombatGame.create>;
} {
  const shell = new GameShell({
    title: tankCombatGame.meta.name,
    chips: tankCombatGame.meta.hud?.map((chip) => ({
      key: chip.key,
      label: chip.label,
      value: chip.initial,
    })),
    pad: tankCombatGame.meta.pad ?? null,
  });
  const game = tankCombatGame.create({ shell });
  const scene = game.scenes[0] as TankCombatScene;
  scene.create();
  return { shell, scene, game };
}

function clickDialog(shell: GameShell, label: string): void {
  const button = [...shell.root.querySelectorAll("button")].find((node) => node.textContent?.trim() === label);
  if (!button) throw new Error(`Dialog button "${label}" not found.`);
  button.click();
}

function tick(scene: TankCombatScene, frames: number): void {
  for (let step = 0; step < frames; step += 1) scene.update(step * 16, 16);
}

function seedProgress(unlocked: number, bestScore = 0): void {
  localStorage.setItem(
    "gamespace.v2.tank-combat",
    JSON.stringify({
      schema: 1,
      unlocked,
      bestScore,
      bestLevel: Math.max(0, unlocked - 1),
      clears: Math.max(0, unlocked - 1),
    }),
  );
}

function chip(shell: GameShell, label: string): string {
  const chips = [...shell.root.querySelectorAll(".shell-chip")];
  const node = chips.find((entry) => entry.querySelector(".shell-chip-label")?.textContent === label);
  return node?.querySelector("b")?.textContent ?? "";
}

describe("tank-combat scene", () => {
  beforeEach(() => localStorage.clear());

  it("mounts, opens the tank bay and rolls out", () => {
    const { shell, scene, game } = mount();
    expect(shell.isDialogOpen("hangar")).toBe(true);
    const row = [...shell.root.querySelectorAll("button")].find((node) =>
      node.textContent?.includes("Medium Tank"),
    );
    expect(row).toBeDefined();
    row?.click();
    expect(scene.session.state.pick).toBe("medium");
    clickDialog(shell, "Roll out");
    expect(shell.isDialogOpen("hangar")).toBe(false);
    tick(scene, 40);
    expect(scene.session.state.phase).toBe("rollout");

    tick(scene, 180);
    expect(scene.session.state.phase).not.toBe("pick");
    expect(scene.session.state.player).not.toBeNull();
    expect(shell.root.querySelectorAll(".shell-chip b").length).toBeGreaterThan(0);

    game.help?.();
    expect(shell.isDialogOpen("help")).toBe(true);
    shell.hideDialog("help");
    game.cheats?.();
    expect(shell.isDialogOpen("cheats")).toBe(true);
    shell.hideDialog("cheats");
    game.pause?.(true);
    game.pause?.(false);
    game.restart?.();
    shell.destroy();
  });

  it("randomises the tank from the bay and keeps it open", () => {
    const { shell, scene } = mount();
    clickDialog(shell, "Random tank");
    expect(scene.session.state.pick).not.toBeNull();
    expect(shell.isDialogOpen("hangar")).toBe(true);
    shell.destroy();
  });

  it("opens the result dialog when a level ends and starts the next one", () => {
    const { shell, scene } = mount();
    shell.hideDialog("hangar");
    scene.session.begin("medium");
    const state = scene.session.state;
    state.phase = "over";
    state.winner = 1;
    scene.session.step(1 / 60);
    expect(shell.isDialogOpen("result")).toBe(true);

    const next = [...shell.root.querySelectorAll("button")].find(
      (node) => node.textContent?.trim() === "Retry level",
    );
    expect(next).toBeDefined();
    next?.click();
    expect(shell.isDialogOpen("result")).toBe(false);
    expect(scene.session.state.phase).toBe("rollout");
    shell.destroy();
  });

  it("keeps the cheat toggles and level picker working", () => {
    const { shell, scene } = mount();
    shell.hideDialog("hangar");
    scene.session.begin("light");
    expect(scene.session.toggleCheat("god")).toBe(true);
    expect(scene.session.toggleCheat("god")).toBe(false);
    scene.session.cheatScore();
    scene.session.cheatHeal();
    expect(scene.session.load(105)).toBe(true);
    expect(scene.session.state.wave).toBe(105);
    tick(scene, 20);
    shell.destroy();
  });

  it("resumes the HUD level chip and next-level flow from saved progress", () => {
    seedProgress(100, 4321);
    const { shell, scene } = mount();
    expect(scene.session.levelIndex).toBe(100);
    expect(scene.session.endless).toBe(false);
    expect(scene.session.bestScore).toBe(4321);
    expect(chip(shell, "LEVEL")).toBe("100/100");
    expect(chip(shell, "BEST")).toBe("4321");

    // Starting a run continues at the resumed level instead of level 1.
    shell.hideDialog("hangar");
    expect(scene.session.begin("medium")).toBe(true);
    expect(scene.session.state.wave).toBe(100);
    expect(chip(shell, "LEVEL")).toBe("100/100");
    shell.destroy();
  });

  it("keeps resumed level 101 in endless mode", () => {
    seedProgress(101);
    const { shell, scene } = mount();
    expect(scene.session.levelIndex).toBe(101);
    expect(scene.session.endless).toBe(true);
    expect(chip(shell, "LEVEL")).toBe("E101");

    scene.session.newRun();
    expect(scene.session.levelIndex).toBe(101);
    expect(chip(shell, "LEVEL")).toBe("E101");
    shell.destroy();
  });
});
