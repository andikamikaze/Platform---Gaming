// @vitest-environment happy-dom
import { describe, expect, it, vi } from "vitest";

// happy-dom has no 2D canvas, so Phaser cannot boot here. The wiring under
// test is the DOM/session side, which runs before the Phaser scene is created.
vi.mock("phaser", () => {
  class Scene {}
  return { default: { Scene, Scenes: { Events: { SHUTDOWN: "shutdown" } } } };
});

import { GameShell } from "../../shell/GameShell";
import { blockPaintGame } from "./index";

function createShell(): GameShell {
  return new GameShell({
    title: blockPaintGame.meta.name,
    chips: blockPaintGame.meta.hud?.map((chip) => ({
      key: chip.key,
      label: chip.label,
      value: chip.initial,
    })),
    pad: blockPaintGame.meta.pad ?? null,
  });
}

describe("block-paint game wiring", () => {
  it("creates the scene and exposes the HUD chips", () => {
    const shell = createShell();
    const game = blockPaintGame.create({ shell });

    expect(game.scenes).toHaveLength(1);
    expect(blockPaintGame.meta.id).toBe("block-paint");
    expect(blockPaintGame.meta.hud?.map((chip) => chip.key)).toEqual([
      "level",
      "painted",
      "moves",
      "best",
      "status",
    ]);

    game.destroy();
    shell.destroy();
  });

  it("exposes help and cheat dialogs through the shell", () => {
    const shell = createShell();
    const game = blockPaintGame.create({ shell });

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
