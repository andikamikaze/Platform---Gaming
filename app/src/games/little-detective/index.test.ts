// @vitest-environment happy-dom
import { describe, expect, it, vi } from "vitest";

// happy-dom has no 2D canvas, so Phaser cannot boot here. The wiring under
// test is the DOM/session side, which runs before the Phaser scene is created.
vi.mock("phaser", () => {
  class Scene {}
  return { default: { Scene, Scenes: { Events: { SHUTDOWN: "shutdown" } } } };
});

import { GameShell } from "../../shell/GameShell";
import { littleDetectiveGame } from "./index";

describe("little-detective game wiring", () => {
  it("exposes the shell HUD, help and cheat dialogs", () => {
    const shell = new GameShell({
      title: littleDetectiveGame.meta.name,
      chips: littleDetectiveGame.meta.hud?.map((chip) => ({
        key: chip.key,
        label: chip.label,
        value: chip.initial,
      })),
      pad: littleDetectiveGame.meta.pad ?? null,
    });
    const game = littleDetectiveGame.create({ shell });

    expect(game.scenes).toHaveLength(1);
    expect(shell.root.querySelectorAll(".shell-chip")).toHaveLength(7);
    expect(shell.root.querySelectorAll(".shell-pad").length).toBeGreaterThan(0);

    game.help?.();
    expect(shell.isDialogOpen("help")).toBe(true);
    expect(shell.root.textContent).toContain("Main Detective Board");
    shell.hideDialog("help");

    game.cheats?.();
    expect(shell.isDialogOpen("cheats")).toBe(true);
    expect(shell.root.textContent).toContain("Reveal the culprit");
    shell.hideDialog("cheats");

    game.destroy();
    shell.destroy();
  });
});
