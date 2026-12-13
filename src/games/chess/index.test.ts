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
import { chessGame } from "./index";

describe("chess game wiring", () => {
  it("exposes the shell HUD, pad, help and cheat dialogs", () => {
    const shell = new GameShell({
      title: chessGame.meta.name,
      chips: chessGame.meta.hud?.map((chip) => ({
        key: chip.key,
        label: chip.label,
        value: chip.initial,
      })),
      pad: chessGame.meta.pad ?? null,
    });
    const game = chessGame.create({ shell });

    expect(game.scenes).toHaveLength(1);
    expect(shell.root.querySelectorAll(".shell-chip")).toHaveLength(8);
    // Four d-pad keys plus Select, Hint, Undo and Flip.
    expect(shell.root.querySelectorAll(".shell-key")).toHaveLength(8);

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

  it("declares two player modes without hidden information", () => {
    expect(chessGame.meta.id).toBe("chess");
    expect(chessGame.meta.modes).toEqual(["soloBot", "local", "room"]);
    expect(chessGame.meta.layouts).toEqual(["single", "hotseat"]);
    expect(chessGame.meta.maxPlayers).toBe(2);
    expect(chessGame.meta.hiddenInfo).toBe(false);
  });
});
