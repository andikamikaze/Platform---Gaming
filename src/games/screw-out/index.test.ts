// @vitest-environment happy-dom
import { describe, expect, it, vi } from "vitest";

// happy-dom has no 2D canvas, so Phaser cannot boot here. The wiring under
// test is the DOM/session side, which runs before the Phaser scene is created.
vi.mock("phaser", () => {
  class Scene {}
  return { default: { Scene, Scenes: { Events: { SHUTDOWN: "shutdown" } } } };
});

import { GameShell } from "../../shell/GameShell";
import { screwOutGame } from "./index";

function createShell(): GameShell {
  return new GameShell({
    title: screwOutGame.meta.name,
    chips: screwOutGame.meta.hud?.map((chip) => ({
      key: chip.key,
      label: chip.label,
      value: chip.initial,
    })),
    pad: screwOutGame.meta.pad ?? null,
  });
}

describe("screw-out game wiring", () => {
  it("exposes shared menu data and starts a run before the Phaser scene is created", () => {
    const shell = createShell();
    const game = screwOutGame.create({ shell });

    expect(game.scenes).toHaveLength(1);
    expect(shell.isDialogOpen("start")).toBe(false);

    const menu = game.menu?.();
    expect(menu).not.toBeNull();
    const play = menu?.actions.find((action) => action.primary);
    expect(play).toBeDefined();
    play?.onSelect?.();

    game.restart?.();
    game.destroy();
    shell.destroy();
  });

  it("exposes help and cheat dialogs through the shell", () => {
    const shell = createShell();
    const game = screwOutGame.create({ shell });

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
