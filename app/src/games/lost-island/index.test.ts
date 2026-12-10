// @vitest-environment happy-dom
import { describe, expect, it, vi } from "vitest";

// happy-dom has no 2D canvas, so Phaser cannot boot here. The wiring under
// test is the DOM/dialog side, which runs before the Phaser scene is created.
vi.mock("phaser", () => {
  class Scene {}
  return { default: { Scene, Scenes: { Events: { SHUTDOWN: "shutdown" } } } };
});

import { GameShell } from "../../shell/GameShell";
import { lostIslandGame } from "./index";

function createShell(): GameShell {
  return new GameShell({
    title: lostIslandGame.meta.name,
    chips: lostIslandGame.meta.hud?.map((chip) => ({
      key: chip.key,
      label: chip.label,
      value: chip.initial,
    })),
    pad: lostIslandGame.meta.pad ?? null,
  });
}

function buttonByText(root: HTMLElement, text: string): HTMLButtonElement | undefined {
  return [...root.querySelectorAll("button")].find((button) => button.textContent === text) as
    | HTMLButtonElement
    | undefined;
}

describe("lost-island game wiring", () => {
  it("creates one scene and opens the help dialog", () => {
    const shell = createShell();
    const game = lostIslandGame.create({ shell });

    expect(game.scenes).toHaveLength(1);
    game.help?.();
    expect(shell.isDialogOpen("help")).toBe(true);
    expect(shell.root.textContent).toContain("Gather resources");
    shell.hideDialog("help");

    game.destroy();
    shell.destroy();
  });

  it("toggles cheats from the cheats dialog", () => {
    const shell = createShell();
    const game = lostIslandGame.create({ shell });

    game.cheats?.();
    expect(shell.isDialogOpen("cheats")).toBe(true);
    buttonByText(shell.root, "God mode (you): OFF")?.click();
    expect(buttonByText(shell.root, "God mode (you): ON")).toBeDefined();
    buttonByText(shell.root, "Freeze time: OFF")?.click();
    expect(buttonByText(shell.root, "Freeze time: ON")).toBeDefined();
    buttonByText(shell.root, "+5 all resources")?.click();
    expect(buttonByText(shell.root, "+5 all resources")).toBeDefined();

    game.destroy();
    shell.destroy();
  });

  it("restarts the current level without a mounted Phaser scene", () => {
    const shell = createShell();
    const game = lostIslandGame.create({ shell });
    expect(() => game.restart?.()).not.toThrow();
    game.destroy();
    shell.destroy();
  });
});
