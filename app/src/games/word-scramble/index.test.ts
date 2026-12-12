// @vitest-environment happy-dom
import { describe, expect, it, vi } from "vitest";

// happy-dom has no 2D canvas, so Phaser cannot boot here. The wiring under
// test is the DOM/session side, which runs before the Phaser scene is created.
vi.mock("phaser", () => {
  class Scene {}
  return { default: { Scene, Scenes: { Events: { SHUTDOWN: "shutdown" } } } };
});

import { GameShell } from "../../shell/GameShell";
import { wordScrambleGame } from "./index";

function createShell(): GameShell {
  return new GameShell({
    title: wordScrambleGame.meta.name,
    chips: wordScrambleGame.meta.hud?.map((chip) => ({
      key: chip.key,
      label: chip.label,
      value: chip.initial,
    })),
    pad: wordScrambleGame.meta.pad ?? null,
  });
}

describe("word-scramble game wiring", () => {
  it("creates the scene and exposes the HUD chips", () => {
    const shell = createShell();
    const game = wordScrambleGame.create({ shell });

    expect(game.scenes).toHaveLength(1);
    expect(wordScrambleGame.meta.id).toBe("word-scramble");
    expect(wordScrambleGame.meta.category).toBe("words");
    expect(wordScrambleGame.meta.modes).toEqual(["solo", "room"]);
    expect(wordScrambleGame.meta.maxPlayers).toBe(4);
    expect(wordScrambleGame.meta.hud?.map((chip) => chip.key)).toEqual([
      "level",
      "score",
      "time",
      "solved",
      "wrong",
      "best",
    ]);
    expect(wordScrambleGame.meta.pad?.actions?.map((action) => action.id)).toEqual([
      "del",
      "clear",
      "submit",
      "skip",
    ]);

    game.destroy();
    shell.destroy();
  });

  it("exposes help and cheat dialogs through the shell", () => {
    const shell = createShell();
    const game = wordScrambleGame.create({ shell });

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
