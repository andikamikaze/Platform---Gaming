// @vitest-environment happy-dom
import { describe, expect, it, vi } from "vitest";

// happy-dom has no 2D canvas, so Phaser cannot boot here. The wiring under
// test is the DOM/session side, which runs before the Phaser scene is created.
vi.mock("phaser", () => {
  class Scene {
    constructor(_key?: string) {}
  }
  return { default: { Scene, Scenes: { Events: { SHUTDOWN: "shutdown" } } } };
});

import { GameShell } from "../../shell/GameShell";
import { target24Game } from "./index";

describe("target-24 game wiring", () => {
  it("exposes the shell HUD, pad, help and cheat dialogs", () => {
    const shell = new GameShell({
      title: target24Game.meta.name,
      chips: target24Game.meta.hud?.map((chip) => ({
        key: chip.key,
        label: chip.label,
        value: chip.initial,
      })),
      pad: target24Game.meta.pad ?? null,
    });
    const game = target24Game.create({ shell });

    expect(game.scenes).toHaveLength(1);
    expect(target24Game.meta.id).toBe("target-24");
    expect(target24Game.meta.maxPlayers).toBe(1);
    expect(shell.root.querySelectorAll(".shell-chip")).toHaveLength(5);
    // No d-pad: Undo, Hint, Skip and Reset actions only.
    expect(shell.root.querySelectorAll(".shell-key")).toHaveLength(4);

    game.help?.();
    expect(shell.isDialogOpen("help")).toBe(true);
    shell.hideDialog("help");

    game.cheats?.();
    expect(shell.isDialogOpen("cheats")).toBe(true);
    expect(
      shell.root.querySelectorAll('[data-overlay="dialog-cheats"] .shell-dialog-body .shell-button'),
    ).toHaveLength(6);
    shell.hideDialog("cheats");

    game.destroy();
    shell.destroy();
  });
});
