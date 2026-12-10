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
import { alphabetLearningGame } from "./index";

describe("alphabet-learning game wiring", () => {
  it("exposes the shell HUD, pad, dialogs and campaign actions", () => {
    const shell = new GameShell({
      title: alphabetLearningGame.meta.name,
      categoryLabel: alphabetLearningGame.meta.catLabel,
      chips: alphabetLearningGame.meta.hud?.map((chip) => ({
        key: chip.key,
        label: chip.label,
        value: chip.initial,
      })),
      pad: alphabetLearningGame.meta.pad ?? null,
    });
    const game = alphabetLearningGame.create({ shell });

    expect(game.scenes).toHaveLength(1);
    expect(alphabetLearningGame.meta.id).toBe("alphabet-learning");
    expect(alphabetLearningGame.meta.maxPlayers).toBe(1);
    expect(alphabetLearningGame.meta.hiddenInfo).toBe(false);
    expect(shell.root.querySelectorAll(".shell-chip")).toHaveLength(4);
    // Four d-pad keys plus Pick, Hint and Skip.
    expect(shell.root.querySelectorAll(".shell-key")).toHaveLength(7);

    // First run opens the guide automatically.
    expect(shell.isDialogOpen("help")).toBe(true);
    shell.hideDialog("help");

    game.help?.();
    expect(shell.isDialogOpen("help")).toBe(true);
    shell.hideDialog("help");

    game.cheats?.();
    expect(shell.isDialogOpen("cheats")).toBe(true);
    expect(
      shell.root.querySelectorAll('[data-overlay="dialog-cheats"] .shell-overlay-actions .shell-button'),
    ).toHaveLength(7);
    shell.hideDialog("cheats");

    game.destroy();
    shell.destroy();
  });
});
