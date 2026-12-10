// @vitest-environment happy-dom
import { describe, expect, it, vi } from "vitest";

// happy-dom has no 2D canvas, so Phaser cannot boot here. The wiring under
// test is the DOM/session side, which runs before the Phaser scene is created.
vi.mock("phaser", () => {
  class Scene {}
  return { default: { Scene, Scenes: { Events: { SHUTDOWN: "shutdown" } } } };
});

import { GameShell } from "../../shell/GameShell";
import { farmingMiniGame } from "./index";

function createShell(): GameShell {
  return new GameShell({
    title: farmingMiniGame.meta.name,
    chips: farmingMiniGame.meta.hud?.map((chip) => ({
      key: chip.key,
      label: chip.label,
      value: chip.initial,
    })),
    pad: farmingMiniGame.meta.pad ?? null,
  });
}

describe("farming-mini game wiring", () => {
  it("exposes the shell HUD, pad, help and cheat dialogs", () => {
    const shell = createShell();
    const game = farmingMiniGame.create({ shell });

    expect(game.scenes).toHaveLength(1);
    expect(shell.root.querySelectorAll(".shell-chip")).toHaveLength(8);
    // Four dpad keys plus Use, Tool, Seed and Hint.
    expect(shell.root.querySelectorAll(".shell-key")).toHaveLength(8);

    expect(typeof game.pause).toBe("function");
    expect(typeof game.restart).toBe("function");
    expect(typeof game.help).toBe("function");
    expect(typeof game.cheats).toBe("function");
    expect(typeof game.destroy).toBe("function");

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
