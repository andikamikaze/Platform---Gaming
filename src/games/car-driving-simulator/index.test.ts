// @vitest-environment happy-dom
import { describe, expect, it, vi } from "vitest";

// happy-dom has no 2D canvas, so Phaser cannot boot here. The wiring under
// test is the DOM/session side, which runs before the Phaser scene is created.
vi.mock("phaser", () => {
  class Scene {}
  return { default: { Scene, Scenes: { Events: { SHUTDOWN: "shutdown" } } } };
});

import { GameShell } from "../../shell/GameShell";
import { carDrivingSimulatorGame } from "./index";

function createShell(): GameShell {
  return new GameShell({
    title: carDrivingSimulatorGame.meta.name,
    chips: carDrivingSimulatorGame.meta.hud?.map((chip) => ({
      key: chip.key,
      label: chip.label,
      value: chip.initial,
    })),
    pad: carDrivingSimulatorGame.meta.pad ?? null,
  });
}

describe("car-driving-simulator game wiring", () => {
  it("creates the scene and exposes the HUD chips", () => {
    const shell = createShell();
    const game = carDrivingSimulatorGame.create({ shell });

    expect(game.scenes).toHaveLength(1);
    expect(carDrivingSimulatorGame.meta.id).toBe("car-driving-simulator");
    expect(carDrivingSimulatorGame.meta.modes).toEqual(["solo"]);
    expect(carDrivingSimulatorGame.meta.maxPlayers).toBe(1);
    expect(carDrivingSimulatorGame.meta.hud?.map((chip) => chip.key)).toEqual([
      "level",
      "road",
      "score",
      "target",
      "time",
      "best",
      "status",
    ]);
    expect(carDrivingSimulatorGame.meta.pad?.actions?.map((action) => action.id)).toEqual([
      "left",
      "right",
      "start",
    ]);

    game.destroy();
    shell.destroy();
  });

  it("exposes the help dialog through the shell", () => {
    const shell = createShell();
    const game = carDrivingSimulatorGame.create({ shell });

    game.help?.();
    expect(shell.isDialogOpen("help")).toBe(true);
    shell.hideDialog("help");

    game.destroy();
    shell.destroy();
  });
});
