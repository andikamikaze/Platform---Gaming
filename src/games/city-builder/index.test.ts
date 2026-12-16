// @vitest-environment happy-dom
import { describe, expect, it, vi } from "vitest";

// happy-dom has no 2D canvas, so Phaser cannot boot here. The wiring under
// test is the DOM/session side, which runs before the Phaser scene starts.
vi.mock("phaser", () => {
  class Scene {}
  return { default: { Scene, Scenes: { Events: { SHUTDOWN: "shutdown" } } } };
});

import { GameShell } from "../../shell/GameShell";
import { miniCityBuilderGame } from "./index";

describe("city-builder game wiring", () => {
  it("exposes HUD chips, pad actions, help and cheat dialogs", () => {
    const shell = new GameShell({
      title: miniCityBuilderGame.meta.name,
      chips: miniCityBuilderGame.meta.hud?.map((chip) => ({
        key: chip.key,
        label: chip.label,
        value: chip.initial,
      })),
      pad: miniCityBuilderGame.meta.pad ?? null,
    });
    const game = miniCityBuilderGame.create({ shell });

    expect(miniCityBuilderGame.meta.id).toBe("city-builder");
    expect(miniCityBuilderGame.meta.category).toBe("simulation");
    expect(miniCityBuilderGame.meta.layouts).toEqual(["single"]);
    expect(miniCityBuilderGame.meta.maxPlayers).toBe(1);
    expect(miniCityBuilderGame.meta.pixelArt).toBe(true);
    expect(miniCityBuilderGame.meta.pad?.actions?.map((action) => action.id)).toEqual([
      "cycle",
      "ok",
      "del",
      "pass",
      "hint",
    ]);
    expect(game.scenes).toHaveLength(1);
    expect(shell.root.querySelectorAll(".shell-chip")).toHaveLength(7);
    expect(shell.root.querySelectorAll(".shell-stick")).toHaveLength(1);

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
