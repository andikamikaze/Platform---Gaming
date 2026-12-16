// @vitest-environment happy-dom
import { describe, expect, it, vi } from "vitest";

vi.mock("phaser", () => {
  class Scene {
    tweens = { killAll: (): void => {} };
  }
  return { default: { Scene, Scenes: { Events: { SHUTDOWN: "shutdown" } } } };
});

import { GameShell } from "../../shell/GameShell";
import { scrabbleGame } from "./index";

describe("scrabble game wiring", () => {
  it("exposes the shell HUD, pad, menu, help and cheat dialogs", () => {
    const shell = new GameShell({
      title: scrabbleGame.meta.name,
      chips: scrabbleGame.meta.hud?.map((chip) => ({
        key: chip.key,
        label: chip.label,
        value: chip.initial,
      })),
      pad: scrabbleGame.meta.pad ?? null,
    });
    const game = scrabbleGame.create({ shell });

    expect(game.scenes).toHaveLength(1);
    expect(shell.root.querySelectorAll(".shell-chip")).toHaveLength(5);
    expect(shell.root.querySelectorAll(".shell-key")).toHaveLength(5);
    const menuIds = (game.menu?.()?.actions ?? []).map((a) => a.id);
    expect(menuIds).toContain("solo");
    expect(menuIds).toContain("vsbot");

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
