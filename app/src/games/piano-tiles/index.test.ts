// @vitest-environment happy-dom
import { describe, expect, it, vi } from "vitest";

// happy-dom has no 2D canvas, so Phaser cannot boot here. The wiring under
// test is the DOM/session side, which runs before the Phaser scene is created.
vi.mock("phaser", () => {
  class Scene {}
  return { default: { Scene, Scenes: { Events: { SHUTDOWN: "shutdown" } } } };
});

import { GameShell } from "../../shell/GameShell";
import { pianoTilesGame } from "./index";

function createShell(): GameShell {
  return new GameShell({
    title: pianoTilesGame.meta.name,
    chips: pianoTilesGame.meta.hud?.map((chip) => ({
      key: chip.key,
      label: chip.label,
      value: chip.initial,
    })),
    pad: pianoTilesGame.meta.pad ?? null,
  });
}

describe("piano-tiles game wiring", () => {
  it("creates the scene and exposes the HUD chips", () => {
    const shell = createShell();
    const game = pianoTilesGame.create({ shell });

    expect(game.scenes).toHaveLength(1);
    expect(pianoTilesGame.meta.id).toBe("piano-tiles");
    expect(pianoTilesGame.meta.category).toBe("music");
    expect(pianoTilesGame.meta.modes).toEqual(["solo", "soloBot"]);
    expect(pianoTilesGame.meta.maxPlayers).toBe(1);
    expect(pianoTilesGame.meta.hud?.map((chip) => chip.key)).toEqual([
      "status",
      "level",
      "score",
      "combo",
      "tiles",
      "bot",
      "best",
    ]);
    expect(pianoTilesGame.meta.pad?.actions?.map((action) => action.id)).toEqual([
      "lane0",
      "lane1",
      "lane2",
      "lane3",
    ]);

    game.destroy();
    shell.destroy();
  });

  it("exposes help and cheat dialogs through the shell", () => {
    const shell = createShell();
    const game = pianoTilesGame.create({ shell });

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
