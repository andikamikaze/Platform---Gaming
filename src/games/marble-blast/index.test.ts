// @vitest-environment happy-dom
import { describe, expect, it, vi } from "vitest";

// happy-dom has no 2D canvas, so Phaser cannot boot here. The wiring under
// test is the DOM/session side, which runs before the Phaser scene is created.
vi.mock("phaser", () => {
  class Scene {}
  return { default: { Scene, Scenes: { Events: { SHUTDOWN: "shutdown" } } } };
});

import { GameShell } from "../../shell/GameShell";
import { marbleBlastGame } from "./index";

function createShell(): GameShell {
  return new GameShell({
    title: marbleBlastGame.meta.name,
    chips: marbleBlastGame.meta.hud?.map((chip) => ({
      key: chip.key,
      label: chip.label,
      value: chip.initial,
    })),
    pad: marbleBlastGame.meta.pad ?? null,
  });
}

describe("marble-blast game wiring", () => {
  it("exposes the shell HUD, pad, help and cheat dialogs", () => {
    const shell = createShell();
    const game = marbleBlastGame.create({ shell });

    expect(game.scenes).toHaveLength(1);
    expect(shell.root.querySelectorAll(".shell-chip")).toHaveLength(5);
    // Aim left, Swap, Fire, Aim right and Hint.
    expect(shell.root.querySelectorAll(".shell-key")).toHaveLength(5);

    expect(typeof game.pause).toBe("function");
    expect(typeof game.restart).toBe("function");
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
