// @vitest-environment happy-dom
import { describe, expect, it, vi } from "vitest";

// happy-dom has no 2D canvas, so Phaser cannot boot here. This covers the
// DOM/session wiring that runs before the Phaser scene is created.
vi.mock("phaser", () => {
  class Scene {
    scene = { pause: (): void => {}, resume: (): void => {} };
    scale = {
      width: 900,
      height: 600,
      on: (): void => {},
      off: (): void => {},
    };
  }
  return { default: { Scene, Scenes: { Events: { SHUTDOWN: "shutdown" } } } };
});

import { GameShell } from "../../shell/GameShell";
import { tetrisGame } from "./index";

function createShell(): GameShell {
  return new GameShell({
    title: tetrisGame.meta.name,
    chips: tetrisGame.meta.hud?.map((chip) => ({
      key: chip.key,
      label: chip.label,
      value: chip.initial,
    })),
    pad: tetrisGame.meta.pad ?? null,
  });
}

describe("tetris game wiring", () => {
  it("creates the scene and exposes the HUD chips and pad", () => {
    const shell = createShell();
    const game = tetrisGame.create({ shell });

    expect(game.scenes).toHaveLength(1);
    expect(tetrisGame.meta.id).toBe("tetris");
    expect(tetrisGame.meta.modes).toEqual(["solo", "soloBot"]);
    expect(tetrisGame.meta.hud?.map((chip) => chip.key)).toEqual([
      "level",
      "score",
      "lines",
      "goal",
      "mode",
      "best",
    ]);
    expect(tetrisGame.meta.pad?.dpad).toBe(true);
    expect(tetrisGame.meta.pad?.actions?.map((action) => action.id)).toEqual(["rotate", "drop", "hint"]);

    game.destroy();
    shell.destroy();
  });

  it("opens help and cheat dialogs and restarts safely", () => {
    const shell = createShell();
    const game = tetrisGame.create({ shell });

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
