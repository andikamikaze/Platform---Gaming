// @vitest-environment happy-dom
import { describe, expect, it, vi } from "vitest";

// happy-dom has no 2D canvas, so Phaser cannot boot here. The wiring under
// test is the DOM/session side, which runs before the Phaser scene starts.
vi.mock("phaser", () => {
  class Scene {}
  return { default: { Scene, Scenes: { Events: { SHUTDOWN: "shutdown" } } } };
});

import { GameShell } from "../../shell/GameShell";
import { trueOrFalseGame } from "./index";

describe("true-or-false game wiring", () => {
  it("exposes HUD chips, touch pad, help and cheat dialogs", () => {
    const shell = new GameShell({
      title: trueOrFalseGame.meta.name,
      chips: trueOrFalseGame.meta.hud?.map((chip) => ({
        key: chip.key,
        label: chip.label,
        value: chip.initial,
      })),
      pad: trueOrFalseGame.meta.pad ?? null,
    });
    const game = trueOrFalseGame.create({ shell });

    expect(trueOrFalseGame.meta.id).toBe("true-or-false");
    expect(trueOrFalseGame.meta.category).toBe("trivia");
    expect(trueOrFalseGame.meta.maxPlayers).toBe(4);
    expect(trueOrFalseGame.meta.hiddenInfo).toBe(false);
    expect(game.scenes).toHaveLength(1);
    expect(shell.root.querySelectorAll(".shell-chip")).toHaveLength(6);
    expect(shell.root.querySelectorAll(".shell-key.action")).toHaveLength(4);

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
