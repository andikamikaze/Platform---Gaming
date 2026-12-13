// @vitest-environment happy-dom
import { describe, expect, it, vi } from "vitest";

// happy-dom has no 2D canvas, so Phaser cannot boot here. The wiring under
// test is the DOM/session side, which runs before the Phaser scene is created.
vi.mock("phaser", () => {
  class Scene {}
  return { default: { Scene, Scenes: { Events: { SHUTDOWN: "shutdown" } } } };
});

import { GameShell } from "../../shell/GameShell";
import { slotMachineGame } from "./index";

describe("slot-machine game wiring", () => {
  it("exposes the shell HUD, help and cheat dialogs", () => {
    const shell = new GameShell({
      title: slotMachineGame.meta.name,
      chips: slotMachineGame.meta.hud?.map((chip) => ({
        key: chip.key,
        label: chip.label,
        value: chip.initial,
      })),
      pad: slotMachineGame.meta.pad ?? null,
    });
    const game = slotMachineGame.create({ shell });

    expect(game.scenes).toHaveLength(1);
    expect(shell.root.querySelectorAll(".shell-chip")).toHaveLength(7);
    expect(shell.root.querySelectorAll(".shell-key")).toHaveLength(6);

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
