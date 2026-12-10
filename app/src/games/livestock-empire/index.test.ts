// @vitest-environment happy-dom
import { describe, expect, it, vi } from "vitest";

// happy-dom has no 2D canvas, so Phaser cannot boot here. The wiring under
// test is the DOM/session side, which runs before the Phaser scene is created.
vi.mock("phaser", () => {
  class Scene {}
  return { default: { Scene, Scenes: { Events: { SHUTDOWN: "shutdown" } } } };
});

import { GameShell } from "../../shell/GameShell";
import { livestockEmpireGame } from "./index";

function createShell(): GameShell {
  return new GameShell({
    title: livestockEmpireGame.meta.name,
    chips: livestockEmpireGame.meta.hud?.map((chip) => ({
      key: chip.key,
      label: chip.label,
      value: chip.initial,
    })),
    pad: livestockEmpireGame.meta.pad ?? null,
  });
}

describe("livestock-empire game wiring", () => {
  it("exposes the shell HUD, pad, help and cheat dialogs", () => {
    const shell = createShell();
    const game = livestockEmpireGame.create({ shell });

    expect(game.scenes).toHaveLength(1);
    expect(shell.root.querySelectorAll(".shell-chip")).toHaveLength(7);
    // Five pad actions and no dpad.
    expect(shell.root.querySelectorAll(".shell-key")).toHaveLength(5);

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
