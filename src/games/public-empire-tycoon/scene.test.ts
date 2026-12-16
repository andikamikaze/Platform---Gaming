// @vitest-environment happy-dom
import { beforeEach, describe, expect, it, vi } from "vitest";

// happy-dom has no canvas, so Phaser is replaced by minimal drawing stubs.
// This exercises the city hall render paths: the paper transit map, the
// service counters, buses, ledger wells, the satisfaction meter, the permit
// docket, the action bar, restart/next/pause, cheats and the result dialog.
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
import { publicEmpireTycoonGame } from "./index";
import type { PublicEmpireTycoonScene } from "./scene";
import type { PublicEmpireSession } from "./session";

interface SceneInternals {
  session: PublicEmpireSession;
  pressButton: (index: number) => void;
  runCheat: (kind: "money" | "time" | "win") => void;
}

function mount(): {
  shell: GameShell;
  scene: PublicEmpireTycoonScene;
  session: PublicEmpireSession;
} {
  const shell = new GameShell({
    title: publicEmpireTycoonGame.meta.name,
    chips: publicEmpireTycoonGame.meta.hud?.map((chip) => ({
      key: chip.key,
      label: chip.label,
      value: chip.initial,
    })),
    pad: publicEmpireTycoonGame.meta.pad ?? null,
  });
  const game = publicEmpireTycoonGame.create({ shell });
  const scene = game.scenes[0] as PublicEmpireTycoonScene;
  scene.create();
  const internals = scene as unknown as SceneInternals;
  return { shell, scene, session: internals.session };
}

describe("public-empire-tycoon scene", () => {
  beforeEach(() => localStorage.clear());

  it("declares pixel art and wires the HUD chips and pad to the real bindings", () => {
    expect(publicEmpireTycoonGame.meta.pixelArt).toBe(true);
    expect(publicEmpireTycoonGame.meta.hud?.map((chip) => chip.key)).toEqual([
      "level",
      "money",
      "target",
      "time",
      "reputation",
      "buses",
      "best",
    ]);
    expect(publicEmpireTycoonGame.meta.pad?.actions?.map((action) => action.id)).toEqual([
      "route1",
      "route2",
      "route3",
      "upgrade",
    ]);
    expect(publicEmpireTycoonGame.meta.pad?.dpad).toBe(false);
  });

  it("renders the city hall office, then restarts, advances and pauses", () => {
    const { shell, scene, session } = mount();
    session.state.money = 800;
    session.state.reputation = 42;
    const stop = session.state.stops.find((item) => item.id === 1);
    if (!stop) throw new Error("missing stop 1");
    stop.passengers = 12;
    scene.update(0, 1000);
    expect(session.state.time).toBeGreaterThan(0);

    scene.restartLevel();
    expect(session.state.time).toBe(0);
    scene.nextLevel();
    expect(session.levelIndex).toBe(2);
    scene.setPaused(true);
    scene.setPaused(false);
    scene.update(0, 16);
    shell.destroy();
  });

  it("dispatches a bus from the board button", () => {
    const { shell, scene, session } = mount();
    (scene as unknown as SceneInternals).pressButton(0);
    expect(session.state.buses).toHaveLength(1);
    shell.destroy();
  });

  it("opens the result dialog when the target is reached", () => {
    const { shell, scene, session } = mount();
    session.state.money = session.level.targetMoney;
    scene.update(0, 100);
    expect(shell.isDialogOpen("result")).toBe(true);
    shell.destroy();
  });

  it("applies cheats through the public scene API", () => {
    const { shell, scene, session } = mount();
    const before = session.state.money;
    (scene as unknown as SceneInternals).runCheat("money");
    expect(session.state.money).toBe(before + 500);
    shell.destroy();
  });
});
