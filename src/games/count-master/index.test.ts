// @vitest-environment happy-dom
import { describe, expect, it, vi } from "vitest";

// happy-dom has no 2D canvas, so Phaser cannot boot here. The wiring under
// test is the DOM/session side, which runs before the Phaser scene is created.
vi.mock("phaser", () => {
  class Scene {}
  return { default: { Scene, Scenes: { Events: { SHUTDOWN: "shutdown" } } } };
});

import { GameShell } from "../../shell/GameShell";
import { countMasterGame } from "./index";

function createShell(): GameShell {
  return new GameShell({
    title: countMasterGame.meta.name,
    chips: countMasterGame.meta.hud?.map((chip) => ({
      key: chip.key,
      label: chip.label,
      value: chip.initial,
    })),
    pad: countMasterGame.meta.pad ?? null,
  });
}

describe("count-master game wiring", () => {
  it("creates the scene and exposes the HUD chips", () => {
    const shell = createShell();
    const game = countMasterGame.create({ shell });

    expect(game.scenes).toHaveLength(1);
    expect(countMasterGame.meta.id).toBe("count-master");
    expect(countMasterGame.meta.modes).toEqual(["solo"]);
    expect(countMasterGame.meta.hud?.map((chip) => chip.key)).toEqual([
      "level",
      "crowd",
      "best",
      "dist",
      "target",
      "boss",
      "weapon",
      "status",
    ]);
    expect(countMasterGame.meta.pad?.actions?.map((action) => action.id)).toEqual(["left", "right"]);

    game.destroy();
    shell.destroy();
  });

  it("exposes help and cheat dialogs through the shell", () => {
    const shell = createShell();
    const game = countMasterGame.create({ shell });

    game.help?.();
    expect(shell.isDialogOpen("help")).toBe(true);
    shell.hideDialog("help");

    game.cheats?.();
    expect(shell.isDialogOpen("cheats")).toBe(true);
    shell.hideDialog("cheats");

    game.destroy();
    shell.destroy();
  });

  it("keeps restart wired to the shell", () => {
    const shell = createShell();
    const game = countMasterGame.create({ shell });

    game.restart?.();
    expect(shell.isDialogOpen()).toBe(false);
    expect(shell.isPaused()).toBe(false);

    game.destroy();
    shell.destroy();
  });
});
