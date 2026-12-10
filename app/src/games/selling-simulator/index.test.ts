// @vitest-environment happy-dom
import { describe, expect, it, vi } from "vitest";

// happy-dom has no 2D canvas, so Phaser cannot boot here. The wiring under
// test is the DOM/session side, which runs before the Phaser scene starts.
vi.mock("phaser", () => {
  class Scene {}
  return { default: { Scene, Scenes: { Events: { SHUTDOWN: "shutdown" } } } };
});

import { GameShell } from "../../shell/GameShell";
import { sellingSimulatorGame } from "./index";

describe("selling-simulator game wiring", () => {
  it("exposes HUD chips, pad actions, help and cheat dialogs", () => {
    const shell = new GameShell({
      title: sellingSimulatorGame.meta.name,
      chips: sellingSimulatorGame.meta.hud?.map((chip) => ({
        key: chip.key,
        label: chip.label,
        value: chip.initial,
      })),
      pad: sellingSimulatorGame.meta.pad ?? null,
    });
    const game = sellingSimulatorGame.create({ shell });

    expect(sellingSimulatorGame.meta.id).toBe("selling-simulator");
    expect(sellingSimulatorGame.meta.layouts).toEqual(["single"]);
    expect(sellingSimulatorGame.meta.pad?.actions?.map((action) => action.id)).toEqual([
      "main",
      "undo",
      "wrap",
      "clear",
      "hint",
    ]);
    expect(game.scenes).toHaveLength(1);
    expect(shell.root.querySelectorAll(".shell-chip")).toHaveLength(8);
    expect(shell.root.querySelectorAll(".shell-key.action")).toHaveLength(5);

    game.help?.();
    expect(shell.isDialogOpen("help")).toBe(true);
    shell.hideDialog("help");

    game.cheats?.();
    expect(shell.isDialogOpen("cheats")).toBe(true);
    shell.hideDialog("cheats");

    expect(() => game.restart?.()).not.toThrow();

    game.destroy();
    shell.destroy();
  });
});
