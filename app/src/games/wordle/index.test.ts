// @vitest-environment happy-dom
import { describe, expect, it, vi } from "vitest";

// happy-dom has no 2D canvas, so Phaser cannot boot here. The wiring under
// test is the DOM/session side, which runs before the Phaser scene is created.
vi.mock("phaser", () => {
  class Scene {
    constructor(_config?: unknown) {}
  }
  return { default: { Scene, Scenes: { Events: { SHUTDOWN: "shutdown" } } } };
});

import { GameShell } from "../../shell/GameShell";
import { wordleGame } from "./index";

function press(key: string, code: string): void {
  window.dispatchEvent(new KeyboardEvent("keydown", { key, code, bubbles: true, cancelable: true }));
}

function typeWord(word: string): void {
  for (const letter of word) press(letter, `Key${letter.toUpperCase()}`);
  press("Enter", "Enter");
}

describe("wordle game wiring", () => {
  it("exposes the shell HUD, pad, dialogs and keyboard flow", () => {
    const shell = new GameShell({
      title: wordleGame.meta.name,
      chips: wordleGame.meta.hud?.map((chip) => ({
        key: chip.key,
        label: chip.label,
        value: chip.initial,
      })),
      pad: wordleGame.meta.pad ?? null,
    });
    const game = wordleGame.create({ shell });

    expect(game.scenes).toHaveLength(1);
    expect(wordleGame.meta.id).toBe("wordle");
    expect(wordleGame.meta.maxPlayers).toBe(4);
    expect(shell.root.querySelectorAll(".shell-chip")).toHaveLength(3);
    // Hint and restart actions only (no d-pad).
    expect(shell.root.querySelectorAll(".shell-key")).toHaveLength(2);

    // First run opens the guide automatically.
    expect(shell.isDialogOpen("help")).toBe(true);
    shell.hideDialog("help");

    game.help?.();
    expect(shell.isDialogOpen("help")).toBe(true);
    shell.hideDialog("help");

    game.cheats?.();
    expect(shell.isDialogOpen("cheats")).toBe(true);
    expect(
      shell.root.querySelectorAll('[data-overlay="dialog-cheats"] .shell-overlay-actions .shell-button'),
    ).toHaveLength(5);
    shell.hideDialog("cheats");

    // Level 1 is APPLE: typing it wins and opens the result dialog.
    typeWord("APPLE");
    expect(shell.isDialogOpen("result")).toBe(true);
    const chips = [...shell.root.querySelectorAll(".shell-chip b")].map((node) => node.textContent);
    expect(chips).toEqual(["1", "1/6", "Lv 1"]);

    game.restart?.();
    expect(shell.isDialogOpen("result")).toBe(false);

    game.destroy();
    shell.destroy();
  });
});
