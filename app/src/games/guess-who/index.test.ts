// @vitest-environment happy-dom
import { describe, expect, it, vi } from "vitest";

// happy-dom has no 2D canvas, so Phaser cannot boot here. The wiring under
// test is the DOM/session side, which runs before the Phaser scene is created.
vi.mock("phaser", () => {
  class Scene {
    constructor(_config?: unknown) {}
  }
  return { default: { Scene, Scenes: { Events: { SHUTDOWN: "shutdown" } } } };
});

import { GameShell } from "../../shell/GameShell";
import { guessWhoGame } from "./index";

describe("guess-who game wiring", () => {
  it("exposes the shell HUD, pad, help and cheat dialogs", () => {
    const shell = new GameShell({
      title: guessWhoGame.meta.name,
      chips: guessWhoGame.meta.hud?.map((chip) => ({
        key: chip.key,
        label: chip.label,
        value: chip.initial,
      })),
      pad: guessWhoGame.meta.pad ?? null,
    });
    const game = guessWhoGame.create({ shell });

    expect(game.scenes).toHaveLength(1);
    expect(guessWhoGame.meta.id).toBe("guess-who");
    expect(guessWhoGame.meta.maxPlayers).toBe(1);
    expect(guessWhoGame.meta.hiddenInfo).toBe(false);
    expect(shell.root.querySelectorAll(".shell-chip")).toHaveLength(5);
    // Four d-pad keys plus More clues and Guess.
    expect(shell.root.querySelectorAll(".shell-key")).toHaveLength(6);

    game.help?.();
    expect(shell.isDialogOpen("help")).toBe(true);
    shell.hideDialog("help");

    game.cheats?.();
    expect(shell.isDialogOpen("cheats")).toBe(true);
    expect(
      shell.root.querySelectorAll(
        '[data-overlay="dialog-cheats"] .shell-overlay-actions .shell-button',
      ),
    ).toHaveLength(4);
    shell.hideDialog("cheats");

    game.destroy();
    shell.destroy();
  });
});
