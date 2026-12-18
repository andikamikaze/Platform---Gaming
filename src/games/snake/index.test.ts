// @vitest-environment happy-dom
import { describe, expect, it, vi } from "vitest";

// happy-dom has no 2D canvas, so Phaser cannot boot here. This covers the
// DOM/session wiring that runs before the Phaser scene is created.
vi.mock("phaser", () => {
  class Scene {
    scene = { pause: (): void => {}, resume: (): void => {} };
  }
  return { default: { Scene, Scenes: { Events: { SHUTDOWN: "shutdown" } } } };
});

import { GameShell } from "../../shell/GameShell";
import { snakeGame } from "./index";

function createShell(): GameShell {
  return new GameShell({
    title: snakeGame.meta.name,
    chips: snakeGame.meta.hud?.map((chip) => ({
      key: chip.key,
      label: chip.label,
      value: chip.initial,
    })),
    pad: snakeGame.meta.pad ?? null,
  });
}

describe("snake game wiring", () => {
  it("creates the scene and exposes the HUD chips and pad", () => {
    const shell = createShell();
    const game = snakeGame.create({ shell });

    expect(game.scenes).toHaveLength(1);
    expect(snakeGame.meta.id).toBe("snake");
    expect(snakeGame.meta.modes).toEqual(["solo", "soloBot", "room"]);
    expect(snakeGame.meta.maxPlayers).toBe(2);
    expect(snakeGame.meta.hud?.map((chip) => chip.key)).toEqual([
      "level",
      "score",
      "length",
      "goal",
      "mode",
      "best",
    ]);
    expect(snakeGame.meta.pad?.actions?.map((action) => action.id)).toEqual(["hint", "duel"]);

    game.destroy();
    shell.destroy();
  });

  it("offers an endless shortcut in the main menu", () => {
    const shell = createShell();
    const game = snakeGame.create({ shell });

    const actions = game.menuActions?.() ?? [];
    expect(actions.map((action) => action.id)).toEqual(["endless"]);
    expect(actions[0]?.label).toBe("Mode Endless");

    // The standard menu runs the action before Phaser mounts the scene.
    expect(() => actions[0]?.onSelect?.()).not.toThrow();
    expect(shell.root.textContent).toContain("Endless 1");

    game.destroy();
    shell.destroy();
  });

  it("opens help and cheat dialogs and restarts safely", () => {
    const shell = createShell();
    const game = snakeGame.create({ shell });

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
