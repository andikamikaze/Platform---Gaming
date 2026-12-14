// @vitest-environment happy-dom
import { describe, expect, it, vi } from "vitest";

// happy-dom has no 2D canvas, so Phaser cannot boot here. The wiring under
// test is the DOM/dialog side, which runs before the Phaser scene is created.
vi.mock("phaser", () => {
  class Scene {}
  return { default: { Scene, Scenes: { Events: { SHUTDOWN: "shutdown" } } } };
});

import { GameShell } from "../../shell/GameShell";
import { stickmanNinjaGame } from "./index";

function createShell(): GameShell {
  return new GameShell({
    title: stickmanNinjaGame.meta.name,
    chips: stickmanNinjaGame.meta.hud?.map((chip) => ({
      key: chip.key,
      label: chip.label,
      value: chip.initial,
    })),
    pad: stickmanNinjaGame.meta.pad ?? null,
  });
}

function buttonByText(root: HTMLElement, text: string): HTMLButtonElement | undefined {
  return [...root.querySelectorAll("button")].find((button) => button.textContent === text) as
    | HTMLButtonElement
    | undefined;
}

describe("stickman-ninja game wiring", () => {
  it("creates one scene and opens the help dialog", () => {
    const shell = createShell();
    const game = stickmanNinjaGame.create({ shell });

    expect(game.scenes).toHaveLength(1);
    game.help?.();
    expect(shell.isDialogOpen("help")).toBe(true);
    shell.hideDialog("help");

    game.destroy();
    shell.destroy();
  });

  it("toggles cheats, mode and level navigation from the cheats dialog", () => {
    const shell = createShell();
    const game = stickmanNinjaGame.create({ shell });

    game.cheats?.();
    expect(shell.isDialogOpen("cheats")).toBe(true);

    const godOn = (): HTMLButtonElement | undefined =>
      [...shell.root.querySelectorAll<HTMLButtonElement>('[data-cheat-key="toggles/god"] button')].find(
        (button) => button.textContent === "On",
      );
    godOn()?.click();
    expect(godOn()?.getAttribute("aria-pressed")).toBe("true");

    buttonByText(shell.root, "Mode: Solo")?.click();
    expect(buttonByText(shell.root, "Mode: Race vs Bot")).toBeDefined();

    buttonByText(shell.root, "Level \u25b6")?.click();
    expect(shell.isDialogOpen("cheats")).toBe(true);

    shell.hideDialog("cheats");
    game.destroy();
    shell.destroy();
  });
});
