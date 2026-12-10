// @vitest-environment happy-dom
import { describe, expect, it, vi } from "vitest";

// happy-dom has no 2D canvas, so Phaser cannot boot here. The wiring under
// test is the DOM/session side, which runs before the Phaser scene is created.
vi.mock("phaser", () => {
  class Scene {}
  return { default: { Scene, Scenes: { Events: { SHUTDOWN: "shutdown" } } } };
});

import { GameShell } from "../../shell/GameShell";
import { agricultureEmpireGame } from "./index";

function createShell(): GameShell {
  return new GameShell({
    title: agricultureEmpireGame.meta.name,
    chips: agricultureEmpireGame.meta.hud?.map((chip) => ({
      key: chip.key,
      label: chip.label,
      value: chip.initial,
    })),
    pad: agricultureEmpireGame.meta.pad ?? null,
  });
}

describe("agriculture-empire game wiring", () => {
  it("exposes the shell HUD, pad, help and cheat dialogs", () => {
    const shell = createShell();
    const game = agricultureEmpireGame.create({ shell });

    expect(game.scenes).toHaveLength(1);
    expect(shell.root.querySelectorAll(".shell-chip")).toHaveLength(6);
    // Four dpad keys plus the three seeds, the basket and use.
    expect(shell.root.querySelectorAll(".shell-key")).toHaveLength(9);

    expect(typeof game.pause).toBe("function");
    expect(typeof game.restart).toBe("function");
    expect(typeof game.help).toBe("function");
    expect(typeof game.cheats).toBe("function");
    expect(typeof game.destroy).toBe("function");

    game.help?.();
    expect(shell.isDialogOpen("help")).toBe(true);
    shell.hideDialog("help");

    game.cheats?.();
    expect(shell.isDialogOpen("cheats")).toBe(true);
    shell.hideDialog("cheats");

    game.destroy();
    shell.destroy();
  });

  it("declares a single-player simulation with the campaign HUD", () => {
    const meta = agricultureEmpireGame.meta;
    expect(meta.id).toBe("agriculture-empire");
    expect(meta.category).toBe("simulation");
    expect(meta.modes).toEqual(["solo"]);
    expect(meta.maxPlayers).toBe(1);
    expect(meta.hiddenInfo).toBe(false);
    expect(meta.hud?.map((chip) => chip.key)).toEqual([
      "level",
      "money",
      "target",
      "time",
      "tool",
      "best",
    ]);
    expect(meta.pad?.dpad).toBe(true);
  });
});
