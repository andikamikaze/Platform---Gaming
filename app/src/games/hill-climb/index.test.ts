// @vitest-environment happy-dom
import { describe, expect, it, vi } from "vitest";

// happy-dom has no 2D canvas, so Phaser cannot boot here. The wiring under
// test is the DOM/session side, which runs before the Phaser scene is created.
vi.mock("phaser", () => {
  class Scene {}
  return { default: { Scene, Scenes: { Events: { SHUTDOWN: "shutdown" } } } };
});

import { GameShell } from "../../shell/GameShell";
import { hillClimbGame } from "./index";

function createShell(): GameShell {
  return new GameShell({
    title: hillClimbGame.meta.name,
    chips: hillClimbGame.meta.hud?.map((chip) => ({
      key: chip.key,
      label: chip.label,
      value: chip.initial,
    })),
    pad: hillClimbGame.meta.pad ?? null,
  });
}

describe("hill-climb game wiring", () => {
  it("creates the scene and exposes the HUD chips", () => {
    const shell = createShell();
    const game = hillClimbGame.create({ shell });

    expect(game.scenes).toHaveLength(1);
    expect(hillClimbGame.meta.id).toBe("hill-climb");
    expect(hillClimbGame.meta.modes).toEqual(["soloBot"]);
    expect(hillClimbGame.meta.maxPlayers).toBe(1);
    expect(hillClimbGame.meta.hud?.map((chip) => chip.key)).toEqual([
      "level",
      "target",
      "dist",
      "gap",
      "coins",
      "fuel",
      "status",
      "best",
    ]);
    expect(hillClimbGame.meta.pad?.actions?.map((action) => action.id)).toEqual([
      "brake",
      "gas",
      "hint",
      "levels",
    ]);

    game.destroy();
    shell.destroy();
  });

  it("exposes help and cheat dialogs through the shell", () => {
    const shell = createShell();
    const game = hillClimbGame.create({ shell });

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
