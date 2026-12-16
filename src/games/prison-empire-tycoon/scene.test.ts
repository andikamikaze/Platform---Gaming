// @vitest-environment happy-dom
import { beforeEach, describe, expect, it, vi } from "vitest";

// happy-dom has no canvas, so Phaser is replaced by minimal drawing stubs.
// This exercises the prison scene's pixel-kit render paths: the desk
// wallpaper, the cell-block floor plan, the ledger, the roster, the daily
// report, the action buttons, restart/next/pause, cheats and the result dialog.
vi.mock("phaser", () => {
  class Graphics {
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
import { prisonEmpireTycoonGame } from "./index";
import type { PrisonEmpireScene } from "./scene";
import type { PrisonSession } from "./session";

interface SceneInternals {
  session: PrisonSession;
  runControl: (control: string) => void;
}

function mount(): { shell: GameShell; scene: PrisonEmpireScene; session: PrisonSession } {
  const shell = new GameShell({
    title: prisonEmpireTycoonGame.meta.name,
    chips: prisonEmpireTycoonGame.meta.hud?.map((chip) => ({
      key: chip.key,
      label: chip.label,
      value: chip.initial,
    })),
    pad: prisonEmpireTycoonGame.meta.pad ?? null,
  });
  const game = prisonEmpireTycoonGame.create({ shell });
  const scene = game.scenes[0] as PrisonEmpireScene;
  scene.create();
  const internals = scene as unknown as SceneInternals;
  return { shell, scene, session: internals.session };
}

describe("prison-empire-tycoon scene", () => {
  beforeEach(() => localStorage.clear());

  it("declares pixel art and wires the HUD chips and pad to the real bindings", () => {
    expect(prisonEmpireTycoonGame.meta.pixelArt).toBe(true);
    expect(prisonEmpireTycoonGame.meta.hud?.map((chip) => chip.key)).toEqual([
      "level",
      "day",
      "target",
      "best",
      "money",
      "cells",
      "guards",
      "security",
      "happiness",
      "ai",
    ]);
    expect(prisonEmpireTycoonGame.meta.pad?.actions?.map((action) => action.id)).toEqual([
      "build-cell",
      "hire-guard",
      "upgrade-food",
      "next-day",
    ]);
    expect(prisonEmpireTycoonGame.meta.pad?.dpad).toBe(false);
  });

  it("renders the warden's office, then restarts, advances and pauses", () => {
    const { shell, scene, session } = mount();
    scene.restartLevel();
    expect(session.levelIndex).toBe(1);
    scene.nextLevel();
    expect(session.levelIndex).toBe(2);
    scene.setPaused(true);
    scene.setPaused(false);
    shell.destroy();
  });

  it("opens the result dialog when the target is reached", () => {
    const { shell, scene, session } = mount();
    session.state.money = session.state.targetMoney;
    (scene as unknown as SceneInternals).runControl("next-day");
    expect(shell.isDialogOpen("result")).toBe(true);
    shell.destroy();
  });

  it("applies cheats through the public scene API", () => {
    const { shell, scene, session } = mount();
    const before = session.state.money;
    scene.cheat("money");
    expect(session.state.money).toBe(before + 1000);
    shell.destroy();
  });
});
