// @vitest-environment happy-dom
import { describe, expect, it, vi } from "vitest";

// happy-dom has no 2D canvas, so Phaser is replaced by a tiny stub. This
// exercises the shell wiring (HUD chips, pad, help and cheat dialogs) that
// runs before the Phaser scene is created.
vi.mock("phaser", () => {
  class Scene {
    tweens = { killAll: (): void => {} };
    constructor(_key?: string) {}
  }
  return { default: { Scene, Scenes: { Events: { SHUTDOWN: "shutdown" } } } };
});

import { GameShell } from "../../shell/GameShell";
import { onePageQuestGame } from "./index";

describe("one-page-quest game wiring", () => {
  it("exposes the shell HUD, pad, help and cheat dialogs", () => {
    localStorage.clear();
    const shell = new GameShell({
      title: onePageQuestGame.meta.name,
      chips: onePageQuestGame.meta.hud?.map((chip) => ({
        key: chip.key,
        label: chip.label,
        value: chip.initial,
      })),
      pad: onePageQuestGame.meta.pad ?? null,
    });
    const game = onePageQuestGame.create({ shell });

    expect(game.scenes).toHaveLength(1);
    expect(shell.root.querySelectorAll(".shell-chip")).toHaveLength(7);
    // No d-pad for this game: Roll, Attack and Hint only.
    expect(shell.root.querySelectorAll(".shell-key")).toHaveLength(3);

    game.help?.();
    expect(shell.isDialogOpen("help")).toBe(true);
    shell.hideDialog("help");

    game.cheats?.();
    expect(shell.isDialogOpen("cheats")).toBe(true);
    expect(shell.root.querySelectorAll('[data-overlay="dialog-cheats"] .shell-dialog-body .shell-button')).toHaveLength(4);
    shell.hideDialog("cheats");

    game.destroy();
    shell.destroy();
  });
});
