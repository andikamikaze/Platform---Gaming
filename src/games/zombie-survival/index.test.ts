// @vitest-environment happy-dom
import { describe, expect, it, vi } from "vitest";

// happy-dom has no 2D canvas, so Phaser cannot boot here. The wiring under
// test is the DOM/session side, which runs before the Phaser scene starts.
vi.mock("phaser", () => {
  class Scene {}
  return { default: { Scene, Scenes: { Events: { SHUTDOWN: "shutdown" } } } };
});

import { GameShell } from "../../shell/GameShell";
import { zombieSurvivalGame } from "./index";

describe("zombie-survival game wiring", () => {
  it("exposes HUD chips, pad actions, help and cheat dialogs", () => {
    localStorage.clear();
    const shell = new GameShell({
      title: zombieSurvivalGame.meta.name,
      chips: zombieSurvivalGame.meta.hud?.map((chip) => ({
        key: chip.key,
        label: chip.label,
        value: chip.initial,
      })),
      pad: zombieSurvivalGame.meta.pad ?? null,
    });
    const game = zombieSurvivalGame.create({ shell });

    expect(zombieSurvivalGame.meta.id).toBe("zombie-survival");
    expect(zombieSurvivalGame.meta.layouts).toEqual(["single"]);
    expect(zombieSurvivalGame.meta.modes).toContain("room");
    expect(zombieSurvivalGame.meta.maxPlayers).toBe(2);
    expect(zombieSurvivalGame.meta.pad?.actions?.map((action) => action.id)).toEqual([
      "hit",
      "dash",
      "hint",
    ]);
    expect(zombieSurvivalGame.meta.pad?.actions?.map((action) => action.icon)).toEqual([
      "swords",
      "wind",
      "lightbulb",
    ]);
    expect(game.scenes).toHaveLength(1);
    expect(shell.root.querySelectorAll(".shell-chip")).toHaveLength(8);
    expect(shell.root.querySelectorAll(".shell-stick")).toHaveLength(1);

    game.help?.();
    expect(shell.isDialogOpen("help")).toBe(true);
    shell.hideDialog("help");

    game.cheats?.();
    expect(shell.isDialogOpen("cheats")).toBe(true);
    shell.hideDialog("cheats");

    expect(() => game.restart?.()).not.toThrow();

    game.destroy();
    shell.destroy();
  });
});
