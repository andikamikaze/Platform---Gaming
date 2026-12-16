// @vitest-environment happy-dom
import { beforeEach, describe, expect, it, vi } from "vitest";

// happy-dom has no canvas, so Phaser is replaced by minimal drawing stubs.
// This exercises the courthouse scene's pixel-kit render paths: wallpaper,
// floor-plan window, docket cells, building cards, build marquee, ledger
// footer, restart/next/pause and the result dialog.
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
    setOrigin(): this {
      return this;
    }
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
      keyboard: {
        on: () => undefined,
        removeAllListeners: () => undefined,
      },
      mouse: { disableContextMenu: () => undefined },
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
import { courthouseEmpireTycoonGame } from "./index";
import type { CourthouseEmpireScene } from "./scene";
import type { CourthouseSession } from "./session";

interface SceneInternals {
  session: CourthouseSession;
  toast: (message: string) => void;
}

function mount(): { shell: GameShell; scene: CourthouseEmpireScene; session: CourthouseSession } {
  const shell = new GameShell({
    title: courthouseEmpireTycoonGame.meta.name,
    chips: courthouseEmpireTycoonGame.meta.hud?.map((chip) => ({
      key: chip.key,
      label: chip.label,
      value: chip.initial,
    })),
    pad: courthouseEmpireTycoonGame.meta.pad ?? null,
  });
  const game = courthouseEmpireTycoonGame.create({ shell });
  const scene = game.scenes[0] as CourthouseEmpireScene;
  scene.create();
  const internals = scene as unknown as SceneInternals;
  return { shell, scene, session: internals.session };
}

describe("courthouse-empire-tycoon scene", () => {
  beforeEach(() => localStorage.clear());

  it("declares pixel art and wires HUD chips and pad to the real bindings", () => {
    expect(courthouseEmpireTycoonGame.meta.pixelArt).toBe(true);
    expect(courthouseEmpireTycoonGame.meta.hud?.map((chip) => chip.key)).toEqual([
      "level",
      "money",
      "target",
      "day",
      "best",
      "rep",
      "cases",
      "cap",
      "levelname",
    ]);
    expect(courthouseEmpireTycoonGame.meta.pad?.actions?.map((action) => action.id)).toEqual([
      "courtroom",
      "cell",
      "office",
      "speed",
    ]);
    expect(courthouseEmpireTycoonGame.meta.pad?.dpad).toBe(false);
  });

  it("renders the floor plan, building cards and build marquee, then restarts and advances", () => {
    const { shell, scene, session } = mount();
    session.state.money = 900;
    session.state.buildings.push({ type: "courtroom", x: 0, y: 0 });
    session.state.buildings.push({ type: "cell", x: 1, y: 0 });
    session.state.buildings.push({ type: "office", x: 2, y: 0 });
    session.state.buildMode = "courtroom";
    for (let frame = 0; frame < 4; frame += 1) scene.update(0, 250);
    expect(session.state.day).toBeGreaterThan(0);

    scene.restartLevel();
    expect(session.state.day).toBe(0);
    scene.nextLevel();
    expect(session.levelIndex).toBe(2);
    scene.setPaused(true);
    scene.setPaused(false);
    scene.update(0, 16);
    shell.destroy();
  });

  it("renders endless levels and the small-cell fallback", () => {
    const { shell, scene, session } = mount();
    session.start(101);
    session.state.buildings.push({ type: "courtroom", x: 0, y: 0 });
    scene.update(0, 1000);
    expect(session.endless).toBe(true);
    (scene as unknown as { scale: { width: number; height: number } }).scale.width = 320;
    (scene as unknown as { scale: { width: number; height: number } }).scale.height = 240;
    scene.restartLevel();
    shell.destroy();
  });

  it("opens the result dialog when the target is reached", () => {
    const { shell, scene, session } = mount();
    session.state.money = session.level.targetMoney;
    for (let frame = 0; frame < 4; frame += 1) scene.update(0, 250);
    expect(shell.isDialogOpen("result")).toBe(true);
    shell.destroy();
  });

  it("applies cheats and shows a toast for a rejected action", () => {
    const { shell, scene } = mount();
    scene.cheat("time");
    scene.cheat("win");
    expect(shell.isDialogOpen("result")).toBe(true);
    expect(() => (scene as unknown as SceneInternals).toast("Pilih bangunan dulu.")).not.toThrow();
    shell.destroy();
  });
});
