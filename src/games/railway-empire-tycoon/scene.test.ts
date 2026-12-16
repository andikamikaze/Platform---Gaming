// @vitest-environment happy-dom
import { beforeEach, describe, expect, it, vi } from "vitest";

// happy-dom has no canvas, so Phaser is replaced by minimal drawing stubs.
// This exercises the railway scene's pixel-kit render paths: desktop, dispatch
// header with meters, the 12x12 map with rails/stations/cursor, the ledger and
// the build bar, plus restart/next/pause, builds and the result dialog.
vi.mock("phaser", () => {
  class Graphics {
    clear(): this {
      return this;
    }
    fillStyle(): this {
      return this;
    }
    fillRect(): this {
      return this;
    }
  }

  class Text {
    setOrigin(): this {
      return this;
    }
    setDepth(): this {
      return this;
    }
    setVisible(): this {
      return this;
    }
    setText(): this {
      return this;
    }
    setPosition(): this {
      return this;
    }
  }

  class TileSprite {
    setOrigin(): this {
      return this;
    }
    setDepth(): this {
      return this;
    }
    setSize(): this {
      return this;
    }
  }

  class Zone {
    setInteractive(): this {
      return this;
    }
    on(): this {
      return this;
    }
  }

  class Container {
    add(): this {
      return this;
    }
    removeAll(): this {
      return this;
    }
  }

  class Scene {
    add = {
      graphics: () => new Graphics(),
      text: () => new Text(),
      tileSprite: () => new TileSprite(),
      zone: () => new Zone(),
      container: () => new Container(),
    };
    textures = {
      exists: () => false,
      createCanvas: () => ({
        context: { fillStyle: "", fillRect: () => undefined },
        refresh: () => undefined,
      }),
    };
    scale = { width: 960, height: 540, on: () => undefined, off: () => undefined };
    input = {
      on: () => undefined,
      off: () => undefined,
      keyboard: { on: () => undefined, off: () => undefined },
    };
    cameras = { main: { setBackgroundColor: () => undefined } };
    events = { once: () => undefined };
    time = {
      delayedCall: (_delay: number, callback: () => void) => {
        callback();
        return { remove: () => undefined };
      },
    };
    scene = { pause: () => undefined, resume: () => undefined };

    constructor(_key?: string) {}
  }

  return {
    default: {
      Scene,
      Scenes: { Events: { SHUTDOWN: "shutdown" } },
    },
  };
});

import { GameShell } from "../../shell/GameShell";
import { railwayEmpireTycoonGame } from "./index";
import type { RailwayEmpireTycoonScene } from "./scene";
import type { RailwaySession } from "./session";

interface SceneInternals {
  session: RailwaySession;
  tryBuild: (r: number, c: number) => void;
  toast: (message: string) => void;
}

function mount(): { shell: GameShell; scene: RailwayEmpireTycoonScene; session: RailwaySession } {
  const shell = new GameShell({
    title: railwayEmpireTycoonGame.meta.name,
    chips: railwayEmpireTycoonGame.meta.hud?.map((chip) => ({
      key: chip.key,
      label: chip.label,
      value: chip.initial,
    })),
    pad: railwayEmpireTycoonGame.meta.pad ?? null,
  });
  const game = railwayEmpireTycoonGame.create({ shell });
  const scene = game.scenes[0] as RailwayEmpireTycoonScene;
  scene.create();
  const internals = scene as unknown as SceneInternals;
  return { shell, scene, session: internals.session };
}

describe("railway-empire-tycoon scene", () => {
  beforeEach(() => localStorage.clear());

  it("declares pixel art and wires HUD chips and pad to the real bindings", () => {
    expect(railwayEmpireTycoonGame.meta.pixelArt).toBe(true);
    expect(railwayEmpireTycoonGame.meta.hud?.map((chip) => chip.key)).toEqual([
      "level",
      "scenario",
      "budget",
      "target",
      "cities",
      "tracks",
      "remaining",
      "best",
    ]);
    expect(railwayEmpireTycoonGame.meta.pad?.dpad).toBe(true);
    expect(railwayEmpireTycoonGame.meta.pad?.actions?.map((action) => action.id)).toEqual(["build"]);
  });

  it("renders the office and map, then restarts, advances and pauses", () => {
    const { shell, scene, session } = mount();
    expect(session.levelIndex).toBe(1);
    scene.restartLevel();
    expect(session.board.tracks).toBe(0);
    scene.nextLevel();
    expect(session.levelIndex).toBe(2);
    scene.setPaused(true);
    scene.setPaused(false);
    shell.destroy();
  });

  it("builds from the map cursor and toasts a rejected cell", () => {
    const { shell, scene, session } = mount();
    const internals = scene as unknown as SceneInternals;
    internals.tryBuild(5, 3);
    expect(session.board.tracks).toBe(1);
    expect(session.board.budget).toBe(session.level.startCapital - 100);
    internals.tryBuild(0, 0);
    expect(session.board.tracks).toBe(1);
    expect(() => internals.toast("Tidak bisa membangun di sana.")).not.toThrow();
    shell.destroy();
  });

  it("opens the result dialog when a level is finished", () => {
    const { shell, scene } = mount();
    scene.cheatWin();
    expect(shell.isDialogOpen("result")).toBe(true);
    shell.destroy();
  });
});
