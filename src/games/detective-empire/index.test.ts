// @vitest-environment happy-dom
import { describe, expect, it, vi } from "vitest";

// happy-dom has no WebGL canvas, so Phaser cannot boot here. The wiring under
// test is the DOM/session side, which runs before the Phaser scene starts.
vi.mock("phaser", () => {
  class Scene {}
  return { default: { Scene, Scenes: { Events: { SHUTDOWN: "shutdown" } } } };
});

import { GameShell } from "../../shell/GameShell";
import { detectiveEmpireGame } from "./index";

describe("detective-empire game wiring", () => {
  it("exposes HUD chips, pad actions, help dialog and restart", () => {
    const shell = new GameShell({
      title: detectiveEmpireGame.meta.name,
      chips: detectiveEmpireGame.meta.hud?.map((chip) => ({
        key: chip.key,
        label: chip.label,
        value: chip.initial,
      })),
      pad: detectiveEmpireGame.meta.pad ?? null,
    });
    const game = detectiveEmpireGame.create({ shell });

    expect(detectiveEmpireGame.meta.id).toBe("detective-empire");
    expect(detectiveEmpireGame.meta.layouts).toEqual(["single"]);
    expect(detectiveEmpireGame.meta.pad?.actions?.map((action) => action.id)).toEqual([
      "hire",
      "assign",
      "next",
    ]);
    expect(game.scenes).toHaveLength(1);
    expect(shell.root.querySelectorAll(".shell-chip")).toHaveLength(6);
    expect(shell.root.querySelectorAll(".shell-key.action")).toHaveLength(3);

    game.help?.();
    expect(shell.isDialogOpen("help")).toBe(true);
    shell.hideDialog("help");

    // The legacy game hides its cheat action, so the rewrite exposes none.
    expect(game.cheats).toBeUndefined();
    expect(() => game.restart?.()).not.toThrow();

    game.destroy();
    shell.destroy();
  });
});
