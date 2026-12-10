// @vitest-environment happy-dom
import { describe, expect, it, vi } from "vitest";

// happy-dom has no 2D canvas, so Phaser cannot boot here. The wiring under
// test is the DOM/session side, which runs before the Phaser scene is created.
vi.mock("phaser", () => {
  class Scene {}
  return { default: { Scene, Scenes: { Events: { SHUTDOWN: "shutdown" } } } };
});

import { GameShell } from "../../shell/GameShell";
import { stackTowerGame } from "./index";

function createShell(): GameShell {
  return new GameShell({
    title: stackTowerGame.meta.name,
    chips: stackTowerGame.meta.hud?.map((chip) => ({
      key: chip.key,
      label: chip.label,
      value: chip.initial,
    })),
    pad: stackTowerGame.meta.pad ?? null,
  });
}

describe("stack-tower game wiring", () => {
  it("creates the scene and exposes the HUD chips", () => {
    const shell = createShell();
    const game = stackTowerGame.create({ shell });

    expect(game.scenes).toHaveLength(1);
    expect(stackTowerGame.meta.id).toBe("stack-tower");
    expect(stackTowerGame.meta.modes).toEqual(["soloBot"]);
    expect(stackTowerGame.meta.hud?.map((chip) => chip.key)).toEqual([
      "level",
      "height",
      "target",
      "turn",
      "score",
      "bot",
      "perfect",
      "best",
    ]);
    expect(stackTowerGame.meta.pad?.actions?.map((action) => action.id)).toEqual(["drop", "hint"]);

    game.destroy();
    shell.destroy();
  });

  it("exposes help and cheat dialogs through the shell", () => {
    const shell = createShell();
    const game = stackTowerGame.create({ shell });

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
