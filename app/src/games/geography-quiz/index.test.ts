// @vitest-environment happy-dom
import { describe, expect, it, vi } from "vitest";

// happy-dom has no 2D canvas, so Phaser cannot boot here. The wiring under
// test is the DOM/session side, which runs before the Phaser scene starts.
vi.mock("phaser", () => {
  class Scene {}
  return { default: { Scene, Scenes: { Events: { SHUTDOWN: "shutdown" } } } };
});

import { GameShell } from "../../shell/GameShell";
import { geographyQuizGame } from "./index";

describe("geography-quiz game wiring", () => {
  it("exposes HUD chips, touch pad, help and cheat dialogs", () => {
    const shell = new GameShell({
      title: geographyQuizGame.meta.name,
      chips: geographyQuizGame.meta.hud?.map((chip) => ({
        key: chip.key,
        label: chip.label,
        value: chip.initial,
      })),
      pad: geographyQuizGame.meta.pad ?? null,
    });
    const game = geographyQuizGame.create({ shell });

    expect(geographyQuizGame.meta.id).toBe("geography-quiz");
    expect(geographyQuizGame.meta.category).toBe("educational");
    expect(geographyQuizGame.meta.maxPlayers).toBe(4);
    expect(geographyQuizGame.meta.hiddenInfo).toBe(false);
    expect(game.scenes).toHaveLength(1);
    expect(shell.root.querySelectorAll(".shell-chip")).toHaveLength(7);
    expect(shell.root.querySelectorAll(".shell-key.action")).toHaveLength(2);

    game.help?.();
    expect(shell.isDialogOpen("help")).toBe(true);
    shell.hideDialog("help");

    game.cheats?.();
    expect(shell.isDialogOpen("cheats")).toBe(true);
    shell.hideDialog("cheats");

    game.restart?.();
    game.destroy();
    shell.destroy();
  });
});
