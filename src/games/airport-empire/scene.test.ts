// @vitest-environment happy-dom
import { beforeEach, describe, expect, it, vi } from "vitest";

// happy-dom has no canvas, so Phaser is replaced by minimal drawing stubs.
// This exercises the airport scene's pixel-kit render paths: wallpaper, sky,
// apron, runway, terminal, shop, tower, departure board, ledger panels, radar,
// buttons, restart/next/pause and the result dialog.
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
    setColor(): this {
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
    setScale(): this {
      return this;
    }
    setPosition(): this {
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
      keyboard: {
        on: () => undefined,
        addCapture: () => undefined,
        removeAllListeners: () => undefined,
      },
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
import { airportEmpireGame } from "./index";
import type { AirportEmpireScene } from "./scene";
import type { AirportEmpireSession } from "./session";

interface SceneInternals {
  session: AirportEmpireSession;
  toast: (message: string) => void;
}

function mount(): { shell: GameShell; scene: AirportEmpireScene; session: AirportEmpireSession } {
  const shell = new GameShell({
    title: airportEmpireGame.meta.name,
    chips: airportEmpireGame.meta.hud?.map((chip) => ({
      key: chip.key,
      label: chip.label,
      value: chip.initial,
    })),
    pad: airportEmpireGame.meta.pad ?? null,
  });
  const game = airportEmpireGame.create({ shell });
  const scene = game.scenes[0] as AirportEmpireScene;
  scene.create();
  const internals = scene as unknown as SceneInternals;
  return { shell, scene, session: internals.session };
}

describe("airport-empire scene", () => {
  beforeEach(() => localStorage.clear());

  it("declares pixel art and wires HUD chips and pad to the real bindings", () => {
    expect(airportEmpireGame.meta.pixelArt).toBe(true);
    expect(airportEmpireGame.meta.hud?.map((chip) => chip.key)).toEqual([
      "level",
      "money",
      "target",
      "time",
      "rival",
    ]);
    expect(airportEmpireGame.meta.pad?.actions?.map((action) => action.id)).toEqual([
      "runway",
      "terminal",
      "shop",
      "tower",
      "collect",
    ]);
    expect(airportEmpireGame.meta.pad?.dpad).toBe(false);
  });

  it("renders the office, map and panels, then restarts, advances and pauses", () => {
    const { shell, scene, session } = mount();
    session.state.money = 800;
    session.state.passengers = 120;
    session.state.activeEvent = "Passenger rush";
    scene.update(0, 1000);
    expect(session.state.passengers).toBeGreaterThan(120);

    scene.restartLevel();
    expect(session.state.passengers).toBe(0);
    scene.nextLevel();
    expect(session.levelIndex).toBe(2);
    scene.setPaused(true);
    scene.setPaused(false);
    scene.update(0, 16);
    shell.destroy();
  });

  it("renders endless levels and the departure board rows", () => {
    const { shell, scene, session } = mount();
    session.start(101);
    session.state.buildings.tower = 2;
    scene.update(0, 1000);
    expect(session.endless).toBe(true);
    shell.destroy();
  });

  it("opens the result dialog when the target is reached", () => {
    const { shell, scene, session } = mount();
    session.state.money = session.level.targetMoney;
    scene.update(0, 1000);
    expect(shell.isDialogOpen("result")).toBe(true);
    shell.destroy();
  });

  it("shows a toast for a rejected action", () => {
    const { shell, scene } = mount();
    expect(() => (scene as unknown as SceneInternals).toast("No passengers to cash in yet.")).not.toThrow();
    shell.destroy();
  });
});
