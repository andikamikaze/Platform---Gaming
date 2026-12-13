// @vitest-environment happy-dom
import { describe, expect, it, vi } from "vitest";

// happy-dom has no 2D canvas, so Phaser cannot boot here. The wiring under
// test is the DOM/session side, which runs before the Phaser scene is created.
vi.mock("phaser", () => {
  class Scene {}
  return { default: { Scene, Scenes: { Events: { SHUTDOWN: "shutdown" } } } };
});

import { GameShell } from "../../shell/GameShell";
import { edmPadGame } from "./index";

function createShell(): GameShell {
  return new GameShell({
    title: edmPadGame.meta.name,
    chips: edmPadGame.meta.hud?.map((chip) => ({
      key: chip.key,
      label: chip.label,
      value: chip.initial,
    })),
    pad: edmPadGame.meta.pad ?? null,
  });
}

describe("edm-pad game wiring", () => {
  it("creates the scene and exposes the HUD chips", () => {
    const shell = createShell();
    const game = edmPadGame.create({ shell });

    expect(game.scenes).toHaveLength(1);
    expect(edmPadGame.meta.id).toBe("edm-pad");
    expect(edmPadGame.meta.modes).toEqual(["soloBot", "room"]);
    expect(edmPadGame.meta.maxPlayers).toBe(4);
    expect(edmPadGame.meta.hud?.map((chip) => chip.key)).toEqual([
      "mode",
      "level",
      "score",
      "lives",
      "target",
      "best",
    ]);
    expect(edmPadGame.meta.pad?.actions?.map((action) => action.id)).toEqual(["hint", "mode", "play", "rec", "loops"]);

    game.destroy();
    shell.destroy();
  });

  it("exposes help and cheat dialogs through the shell", () => {
    const shell = createShell();
    const game = edmPadGame.create({ shell });

    game.help?.();
    expect(shell.isDialogOpen("help")).toBe(true);
    shell.hideDialog("help");

    game.cheats?.();
    expect(shell.isDialogOpen("cheats")).toBe(true);
    shell.hideDialog("cheats");

    game.pause?.(true);
    game.pause?.(false);
    game.restart?.();
    game.destroy();
    shell.destroy();
  });
});
