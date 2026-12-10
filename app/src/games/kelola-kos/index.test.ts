// @vitest-environment happy-dom
import { describe, expect, it, vi } from "vitest";

// happy-dom has no 2D canvas, so Phaser cannot boot here. The wiring under
// test is the DOM/session side, which runs before the Phaser scene starts.
vi.mock("phaser", () => {
  class Scene {}
  return { default: { Scene, Scenes: { Events: { SHUTDOWN: "shutdown" } } } };
});

import { GameShell } from "../../shell/GameShell";
import { kelolaKosGame } from "./index";

describe("kelola-kos game wiring", () => {
  it("exposes HUD chips, pad actions, help and cheat dialogs", () => {
    const shell = new GameShell({
      title: kelolaKosGame.meta.name,
      chips: kelolaKosGame.meta.hud?.map((chip) => ({
        key: chip.key,
        label: chip.label,
        value: chip.initial,
      })),
      pad: kelolaKosGame.meta.pad ?? null,
    });
    const game = kelolaKosGame.create({ shell });

    expect(kelolaKosGame.meta.id).toBe("kelola-kos");
    expect(kelolaKosGame.meta.category).toBe("simulation");
    expect(kelolaKosGame.meta.layouts).toEqual(["single"]);
    expect(kelolaKosGame.meta.maxPlayers).toBe(1);
    expect(kelolaKosGame.meta.hiddenInfo).toBe(false);
    expect(kelolaKosGame.meta.pad?.actions?.map((action) => action.id)).toEqual([
      "collect",
      "upgrade",
      "renovate",
      "hint",
    ]);
    expect(game.scenes).toHaveLength(1);
    expect(shell.root.querySelectorAll(".shell-chip")).toHaveLength(4);
    expect(shell.root.querySelectorAll(".shell-key.dpad")).toHaveLength(4);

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
