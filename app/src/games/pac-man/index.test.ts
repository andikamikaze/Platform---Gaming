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
import { pacManGame } from "./index";

function createShell(): GameShell {
  return new GameShell({
    title: pacManGame.meta.name,
    chips: pacManGame.meta.hud?.map((chip) => ({
      key: chip.key,
      label: chip.label,
      value: chip.initial,
    })),
    pad: pacManGame.meta.pad ?? null,
  });
}

describe("pac-man game wiring", () => {
  it("creates the scene and exposes the HUD chips and pad", () => {
    const shell = createShell();
    const game = pacManGame.create({ shell });

    expect(game.scenes).toHaveLength(1);
    expect(pacManGame.meta.id).toBe("pac-man");
    expect(pacManGame.meta.modes).toEqual(["solo"]);
    expect(pacManGame.meta.hud?.map((chip) => chip.key)).toEqual([
      "level",
      "score",
      "best",
      "dots",
      "lives",
      "mode",
      "status",
    ]);
    expect(pacManGame.meta.pad?.actions?.map((action) => action.id)).toEqual(["hint"]);

    game.destroy();
    shell.destroy();
  });

  it("opens help and cheat dialogs and restarts safely", () => {
    const shell = createShell();
    const game = pacManGame.create({ shell });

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
