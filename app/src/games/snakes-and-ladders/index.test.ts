// @vitest-environment happy-dom
import { describe, expect, it, vi } from "vitest";

// happy-dom has no 2D canvas, so Phaser cannot boot here. The wiring under
// test is the DOM/session side, which runs before the Phaser scene is created.
vi.mock("phaser", () => {
  class Scene {
    tweens = { killAll: (): void => {} };
  }
  return { default: { Scene, Scenes: { Events: { SHUTDOWN: "shutdown" } } } };
});

import { GameShell } from "../../shell/GameShell";
import { snakesAndLaddersGame } from "./index";

describe("snakes-and-ladders game wiring", () => {
  it("exposes the shell HUD, pad, help and cheat dialogs", () => {
    const shell = new GameShell({
      title: snakesAndLaddersGame.meta.name,
      chips: snakesAndLaddersGame.meta.hud?.map((chip) => ({
        key: chip.key,
        label: chip.label,
        value: chip.initial,
      })),
      pad: snakesAndLaddersGame.meta.pad ?? null,
    });
    const game = snakesAndLaddersGame.create({ shell });

    expect(game.scenes).toHaveLength(1);
    expect(shell.root.querySelectorAll(".shell-chip")).toHaveLength(8);
    // No d-pad: Roll, Hint and Speed.
    expect(shell.root.querySelectorAll(".shell-key")).toHaveLength(3);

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
