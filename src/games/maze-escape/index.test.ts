// @vitest-environment happy-dom
import { describe, expect, it, vi } from "vitest";

// happy-dom has no 2D canvas, so Phaser cannot boot here. The wiring under
// test is the DOM/dialog side, which runs before the Phaser scene is created.
vi.mock("phaser", () => {
  class Scene {}
  return { default: { Scene, Scenes: { Events: { SHUTDOWN: "shutdown" } } } };
});

import { GameShell } from "../../shell/GameShell";
import { mazeEscapeGame } from "./index";

function createShell(): GameShell {
  return new GameShell({
    title: mazeEscapeGame.meta.name,
    chips: mazeEscapeGame.meta.hud?.map((chip) => ({
      key: chip.key,
      label: chip.label,
      value: chip.initial,
    })),
    pad: mazeEscapeGame.meta.pad ?? null,
  });
}

function buttonByText(root: HTMLElement, text: string): HTMLButtonElement | undefined {
  return [...root.querySelectorAll("button")].find((button) => button.textContent === text) as
    | HTMLButtonElement
    | undefined;
}

function toggleButton(
  root: HTMLElement,
  key: string,
  label: "On" | "Off",
): HTMLButtonElement | undefined {
  const row = root.querySelector(`[data-cheat-key="${key}"]`);
  return [...(row?.querySelectorAll("button") ?? [])].find((button) => button.textContent === label) as
    | HTMLButtonElement
    | undefined;
}

describe("maze-escape game wiring", () => {
  it("creates one scene and opens the help dialog", () => {
    const shell = createShell();
    const game = mazeEscapeGame.create({ shell });

    expect(game.scenes).toHaveLength(1);
    game.help?.();
    expect(shell.isDialogOpen("help")).toBe(true);
    shell.hideDialog("help");

    game.destroy();
    shell.destroy();
  });

  it("toggles cheats from the cheats dialog", () => {
    const shell = createShell();
    const game = mazeEscapeGame.create({ shell });

    game.cheats?.();
    expect(shell.isDialogOpen("cheats")).toBe(true);
    expect(toggleButton(shell.root, "toggles/path", "Off")).toBeDefined();
    toggleButton(shell.root, "toggles/path", "On")?.click();
    expect(toggleButton(shell.root, "toggles/path", "On")?.getAttribute("aria-pressed")).toBe("true");

    buttonByText(shell.root, "Disable all")?.click();
    expect(toggleButton(shell.root, "toggles/path", "Off")?.getAttribute("aria-pressed")).toBe("true");

    game.destroy();
    shell.destroy();
  });
});
