// @vitest-environment happy-dom
import { describe, expect, it, vi } from "vitest";

// happy-dom has no 2D canvas, so Phaser cannot boot here. The wiring under
// test is the DOM/session side, which runs before the Phaser scene is created.
vi.mock("phaser", () => {
  class Scene {}
  return { default: { Scene, Scenes: { Events: { SHUTDOWN: "shutdown" } } } };
});

import { GameShell } from "../../shell/GameShell";
import { roadCrossingGame } from "./index";
import { RoadCrossingSession } from "./session";

function createShell(): GameShell {
  return new GameShell({
    title: roadCrossingGame.meta.name,
    chips: roadCrossingGame.meta.hud?.map((chip) => ({
      key: chip.key,
      label: chip.label,
      value: chip.initial,
    })),
    pad: roadCrossingGame.meta.pad ?? null,
  });
}

describe("road-crossing game wiring", () => {
  it("creates the scene and exposes the HUD chips", () => {
    const shell = createShell();
    const game = roadCrossingGame.create({ shell });

    expect(game.scenes).toHaveLength(1);
    expect(roadCrossingGame.meta.id).toBe("road-crossing");
    expect(roadCrossingGame.meta.modes).toEqual(["soloBot"]);
    expect(roadCrossingGame.meta.maxPlayers).toBe(1);
    expect(roadCrossingGame.meta.hud?.map((chip) => chip.key)).toEqual([
      "level",
      "status",
      "time",
      "target",
      "score",
      "lives",
      "rival",
      "best",
      "first",
    ]);
    expect(roadCrossingGame.meta.pad?.dpad).toBe(true);
    expect(roadCrossingGame.meta.pad?.actions?.map((action) => action.id)).toEqual(["hint"]);

    game.destroy();
    shell.destroy();
  });

  it("exposes help and cheat dialogs through the shell", () => {
    const shell = createShell();
    const game = roadCrossingGame.create({ shell });

    game.help?.();
    expect(shell.isDialogOpen("help")).toBe(true);
    shell.hideDialog("help");

    game.cheats?.();
    expect(shell.isDialogOpen("cheats")).toBe(true);
    shell.hideDialog("cheats");

    game.destroy();
    shell.destroy();
  });

  it("drives campaign state on the session", () => {
    const session = new RoadCrossingSession();
    expect(session.levelIndex).toBe(1);
    expect(session.level.name).toBe("First Steps");
    expect(session.canNavigate(1)).toBe(true);
    expect(session.hintOn).toBe(false);
    session.toggleHint();
    expect(session.hintOn).toBe(true);
    const on = session.toggleCheat("god");
    expect(on).toBe(true);
    expect(session.cheatEnabled("god")).toBe(true);
    expect(session.statusText(false)).toBe("Ready");
  });
});
