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
import { candyLandGame } from "./index";

describe("candy-land game wiring", () => {
  it("exposes the shell HUD, pad, menu, help and cheat dialogs", () => {
    const shell = new GameShell({
      title: candyLandGame.meta.name,
      chips: candyLandGame.meta.hud?.map((chip) => ({
        key: chip.key,
        label: chip.label,
        value: chip.initial,
      })),
      pad: candyLandGame.meta.pad ?? null,
    });
    const game = candyLandGame.create({ shell });

    expect(game.scenes).toHaveLength(1);
    expect(shell.root.querySelectorAll(".shell-chip")).toHaveLength(5);
    expect(shell.root.querySelectorAll(".shell-key")).toHaveLength(2);

    const menu = game.menu?.();
    expect(menu?.actions.map((a) => a.id)).toContain("vsbot2");
    expect(menu?.actions.map((a) => a.id)).toContain("pass4");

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
