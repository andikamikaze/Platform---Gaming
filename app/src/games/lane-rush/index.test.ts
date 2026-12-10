// @vitest-environment happy-dom
import { describe, expect, it, vi } from "vitest";

// happy-dom has no 2D canvas, so Phaser cannot boot here. The wiring under
// test is the DOM/session side, which runs before the Phaser scene is created.
vi.mock("phaser", () => {
  class Scene {}
  return { default: { Scene, Scenes: { Events: { SHUTDOWN: "shutdown" } } } };
});

import { GameShell } from "../../shell/GameShell";
import { laneRushGame } from "./index";
import type { LaneRushScene } from "./scene";
import { LaneRushSession } from "./session";

function createShell(): GameShell {
  return new GameShell({
    title: laneRushGame.meta.name,
    chips: laneRushGame.meta.hud?.map((chip) => ({
      key: chip.key,
      label: chip.label,
      value: chip.initial,
    })),
    pad: laneRushGame.meta.pad ?? null,
  });
}

describe("lane-rush game wiring", () => {
  it("creates the scene and exposes the HUD chips", () => {
    const shell = createShell();
    const game = laneRushGame.create({ shell });

    expect(game.scenes).toHaveLength(1);
    expect(laneRushGame.meta.id).toBe("lane-rush");
    expect(laneRushGame.meta.modes).toEqual(["solo", "soloBot"]);
    expect(laneRushGame.meta.maxPlayers).toBe(1);
    expect(laneRushGame.meta.hud?.map((chip) => chip.key)).toEqual([
      "level",
      "status",
      "time",
      "target",
      "best",
      "mode",
      "dist",
      "hp",
      "first",
    ]);
    expect(laneRushGame.meta.pad?.actions?.map((action) => action.id)).toEqual([
      "hint",
      "garage",
    ]);

    game.destroy();
    shell.destroy();
  });

  it("exposes help, cheat and garage dialogs through the shell", () => {
    const shell = createShell();
    const game = laneRushGame.create({ shell });

    game.help?.();
    expect(shell.isDialogOpen("help")).toBe(true);
    shell.hideDialog("help");

    game.cheats?.();
    expect(shell.isDialogOpen("cheats")).toBe(true);
    shell.hideDialog("cheats");

    const scene = game.scenes[0] as LaneRushScene;
    scene.openGarage();
    expect(shell.isDialogOpen("garage")).toBe(true);
    shell.hideDialog("garage");

    game.destroy();
    shell.destroy();
  });

  it("switches mode and vehicle on the session", () => {
    const session = new LaneRushSession();
    expect(session.duel).toBe(false);
    expect(session.vehicle).toBe("hatch");
    session.setDuel(true);
    session.setVehicle("suv");
    expect(session.duel).toBe(true);
    expect(session.vehicle).toBe("suv");
    expect(session.run.racers).toHaveLength(2);
  });
});
