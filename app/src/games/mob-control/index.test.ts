// @vitest-environment happy-dom
import { describe, expect, it, vi } from "vitest";

// happy-dom has no 2D canvas, so Phaser cannot boot here. The wiring under
// test is the DOM/session side, which runs before the Phaser scene is created.
vi.mock("phaser", () => {
  class Scene {}
  return { default: { Scene, Scenes: { Events: { SHUTDOWN: "shutdown" } } } };
});

import { GameShell } from "../../shell/GameShell";
import { mobControlGame } from "./index";

function createShell(): GameShell {
  return new GameShell({
    title: mobControlGame.meta.name,
    chips: mobControlGame.meta.hud?.map((chip) => ({
      key: chip.key,
      label: chip.label,
      value: chip.initial,
    })),
    pad: mobControlGame.meta.pad ?? null,
  });
}

describe("mob-control game wiring", () => {
  it("creates the scene and exposes the HUD chips", () => {
    const shell = createShell();
    const game = mobControlGame.create({ shell });

    expect(game.scenes).toHaveLength(1);
    expect(mobControlGame.meta.id).toBe("mob-control");
    expect(mobControlGame.meta.modes).toEqual(["soloBot"]);
    expect(mobControlGame.meta.hud?.map((chip) => chip.key)).toEqual([
      "level",
      "score",
      "best",
      "army",
      "champ",
      "side",
      "status",
    ]);
    expect(mobControlGame.meta.pad?.actions?.map((action) => action.id)).toEqual([
      "left",
      "right",
      "fire",
      "champ",
      "hint",
    ]);

    game.destroy();
    shell.destroy();
  });

  it("exposes help and cheat dialogs through the shell", () => {
    const shell = createShell();
    const game = mobControlGame.create({ shell });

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
    const game = mobControlGame.create({ shell });

    game.restart?.();
    expect(shell.isDialogOpen()).toBe(false);
    expect(shell.isPaused()).toBe(false);

    game.destroy();
    shell.destroy();
  });
});
