// @vitest-environment happy-dom
import { beforeEach, describe, expect, it, vi } from "vitest";

// happy-dom has no canvas, so Phaser is replaced by minimal drawing stubs.
// This exercises the port scene's pixel-kit render paths: desktop wallpaper,
// sea, pier, cranes, container stacks, ships, queue cards, the message bar,
// the manifest progress strip, the ledger panels, buttons, restart/next/pause
// and the result dialog.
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
import type { Ship } from "./logic";
import { portEmpireTycoonGame } from "./index";
import type { PortEmpireScene } from "./scene";
import type { PortEmpireSession } from "./session";

interface SceneInternals {
  session: PortEmpireSession;
  act: (action: string) => void;
  toast: (message: string) => void;
}

function mount(): { shell: GameShell; scene: PortEmpireScene; session: PortEmpireSession } {
  const shell = new GameShell({
    title: portEmpireTycoonGame.meta.name,
    chips: portEmpireTycoonGame.meta.hud?.map((chip) => ({
      key: chip.key,
      label: chip.label,
      value: chip.initial,
    })),
    pad: portEmpireTycoonGame.meta.pad ?? null,
  });
  const game = portEmpireTycoonGame.create({ shell });
  const scene = game.scenes[0] as PortEmpireScene;
  scene.create();
  const internals = scene as unknown as SceneInternals;
  return { shell, scene, session: internals.session };
}

function ship(overrides: Partial<Ship> = {}): Ship {
  return {
    id: 1,
    name: "MV Ocean 100",
    cargoToUnload: 10,
    cargoToLoad: 5,
    status: "docked",
    daysWaiting: 0,
    daysInPort: 1,
    noDockDay: 0,
    ...overrides,
  };
}

describe("port-empire-tycoon scene", () => {
  beforeEach(() => localStorage.clear());

  it("declares pixel art and wires HUD chips and pad to the real bindings", () => {
    expect(portEmpireTycoonGame.meta.pixelArt).toBe(true);
    expect(portEmpireTycoonGame.meta.hud?.map((chip) => chip.key)).toEqual([
      "level",
      "day",
      "money",
      "target",
      "rep",
      "cargo",
      "rival",
    ]);
    expect(portEmpireTycoonGame.meta.pad?.actions?.map((action) => action.id)).toEqual([
      "crane",
      "warehouse",
      "next_day",
    ]);
    expect(portEmpireTycoonGame.meta.pad?.dpad).toBe(false);
  });

  it("renders the harbor with docked and waiting ships, then restarts, advances and pauses", () => {
    const { shell, scene, session } = mount();
    session.state.ships = [
      ship({ id: 1 }),
      ship({ id: 2, name: "SS Cargo 200", status: "waiting", daysWaiting: 4, daysInPort: 0 }),
      ship({ id: 3, name: "Blue Wave 300", status: "waiting", daysWaiting: 6, daysInPort: 0 }),
    ];
    // A cheat forces a HUD event, which re-renders the changed harbor state.
    scene.cheat("money");
    expect(session.state.money).toBeGreaterThan(5000);

    scene.restartLevel();
    expect(session.state.day).toBe(1);
    scene.nextLevel();
    expect(session.levelIndex).toBe(2);
    scene.setPaused(true);
    scene.setPaused(false);
    scene.update();
    shell.destroy();
  });

  it("renders endless levels and the empty-queue state", () => {
    const { shell, scene, session } = mount();
    session.start(101);
    expect(session.endless).toBe(true);
    session.state.ships = [];
    scene.cheat("reputation");
    shell.destroy();
  });

  it("opens the result dialog when the target is reached", () => {
    const { shell, scene } = mount();
    scene.cheat("win");
    expect(shell.isDialogOpen("result")).toBe(true);
    scene.restartLevel();
    expect(shell.isDialogOpen("result")).toBe(false);
    shell.destroy();
  });

  it("shows a toast for a rejected action", () => {
    const { shell, scene, session } = mount();
    session.state.money = 0;
    const internals = scene as unknown as SceneInternals;
    expect(() => internals.act("build_crane")).not.toThrow();
    expect(session.state.cranes).toBe(2);
    expect(() => internals.toast("Not enough money for that build.")).not.toThrow();
    shell.destroy();
  });
});
