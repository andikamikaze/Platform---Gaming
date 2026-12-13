// @vitest-environment happy-dom
import { describe, expect, it, vi } from "vitest";

// happy-dom has no 2D canvas, so Phaser cannot boot here. The wiring under
// test is the DOM/session side, which runs before the Phaser scene is created.
vi.mock("phaser", () => {
  class Scene {}
  return { default: { Scene, Scenes: { Events: { SHUTDOWN: "shutdown" } } } };
});

import { GameShell } from "../../shell/GameShell";
import { boatSlalomGame } from "./index";

function createShell(): GameShell {
  return new GameShell({
    title: boatSlalomGame.meta.name,
    chips: boatSlalomGame.meta.hud?.map((chip) => ({
      key: chip.key,
      label: chip.label,
      value: chip.initial,
    })),
    pad: boatSlalomGame.meta.pad ?? null,
  });
}

describe("boat-slalom game wiring", () => {
  it("creates the scene and exposes the HUD chips", () => {
    const shell = createShell();
    const game = boatSlalomGame.create({ shell });

    expect(game.scenes).toHaveLength(1);
    expect(boatSlalomGame.meta.id).toBe("boat-slalom");
    expect(boatSlalomGame.meta.modes).toEqual(["soloBot"]);
    expect(boatSlalomGame.meta.maxPlayers).toBe(1);
    expect(boatSlalomGame.meta.hud?.map((chip) => chip.key)).toEqual([
      "level",
      "gate",
      "time",
      "pen",
      "target",
      "first",
      "status",
      "best",
    ]);
    expect(boatSlalomGame.meta.pad?.actions?.map((action) => action.id)).toEqual([
      "left",
      "right",
      "hint",
      "start",
    ]);

    game.destroy();
    shell.destroy();
  });

  it("exposes help and cheat dialogs through the shell", () => {
    const shell = createShell();
    const game = boatSlalomGame.create({ shell });

    game.help?.();
    expect(shell.isDialogOpen("help")).toBe(true);
    shell.hideDialog("help");

    game.cheats?.();
    expect(shell.isDialogOpen("cheats")).toBe(true);
    shell.hideDialog("cheats");

    game.destroy();
    shell.destroy();
  });
});
