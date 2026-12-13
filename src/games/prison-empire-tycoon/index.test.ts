// @vitest-environment happy-dom
import { describe, expect, it, vi } from "vitest";

// happy-dom has no 2D canvas, so Phaser cannot boot here. The wiring under
// test is the DOM/session side, which runs before the Phaser scene starts.
vi.mock("phaser", () => {
  class Scene {}
  return { default: { Scene, Scenes: { Events: { SHUTDOWN: "shutdown" } } } };
});

import { GameShell } from "../../shell/GameShell";
import { prisonEmpireTycoonGame } from "./index";

describe("prison-empire-tycoon game wiring", () => {
  it("exposes HUD chips, pad actions, help and cheat dialogs", () => {
    const shell = new GameShell({
      title: prisonEmpireTycoonGame.meta.name,
      chips: prisonEmpireTycoonGame.meta.hud?.map((chip) => ({
        key: chip.key,
        label: chip.label,
        value: chip.initial,
      })),
      pad: prisonEmpireTycoonGame.meta.pad ?? null,
    });
    const game = prisonEmpireTycoonGame.create({ shell });

    expect(prisonEmpireTycoonGame.meta.id).toBe("prison-empire-tycoon");
    expect(prisonEmpireTycoonGame.meta.category).toBe("simulation");
    expect(prisonEmpireTycoonGame.meta.layouts).toEqual(["single"]);
    expect(prisonEmpireTycoonGame.meta.maxPlayers).toBe(1);
    expect(prisonEmpireTycoonGame.meta.pad?.actions?.map((action) => action.id)).toEqual([
      "build-cell",
      "hire-guard",
      "upgrade-food",
      "next-day",
    ]);
    expect(game.scenes).toHaveLength(1);
    expect(shell.root.querySelectorAll(".shell-chip")).toHaveLength(10);
    expect(shell.root.querySelectorAll(".shell-key.dpad")).toHaveLength(0);
    expect(shell.root.querySelectorAll(".shell-key.action")).toHaveLength(4);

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
