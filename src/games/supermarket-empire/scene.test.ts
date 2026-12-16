// @vitest-environment happy-dom
import { beforeEach, describe, expect, it, vi } from "vitest";

// happy-dom has no canvas, so Phaser is replaced by minimal drawing stubs.
// This exercises the supermarket scene's pixel-kit render paths: wallpaper,
// tiled floor, awning, shelf planogram, customer tokens, day clock, ledger
// rows, receipt footer, restart/next/pause and the result dialog.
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
    destroy(): this {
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
import { supermarketEmpireGame } from "./index";
import type { SupermarketEmpireScene } from "./scene";
import type { SupermarketSession } from "./session";

interface SceneInternals {
  session: SupermarketSession;
  toast: (message: string) => void;
}

function mount(): { shell: GameShell; scene: SupermarketEmpireScene; session: SupermarketSession } {
  const shell = new GameShell({
    title: supermarketEmpireGame.meta.name,
    chips: supermarketEmpireGame.meta.hud?.map((chip) => ({
      key: chip.key,
      label: chip.label,
      value: chip.initial,
    })),
    pad: supermarketEmpireGame.meta.pad ?? null,
  });
  const game = supermarketEmpireGame.create({ shell });
  const scene = game.scenes[0] as SupermarketEmpireScene;
  scene.create();
  const internals = scene as unknown as SceneInternals;
  return { shell, scene, session: internals.session };
}

describe("supermarket-empire scene", () => {
  beforeEach(() => localStorage.clear());

  it("declares pixel art and wires HUD chips and pad to the real bindings", () => {
    expect(supermarketEmpireGame.meta.pixelArt).toBe(true);
    expect(supermarketEmpireGame.meta.hud?.map((chip) => chip.key)).toEqual([
      "level",
      "money",
      "target",
      "day",
      "rep",
      "stock",
      "best",
    ]);
    expect(supermarketEmpireGame.meta.pad?.actions?.map((action) => action.id)).toEqual([
      "restock",
      "shelf",
      "marketing",
    ]);
    expect(supermarketEmpireGame.meta.pad?.dpad).toBe(true);
  });

  it("renders the store and ledger, then restarts, advances and pauses", () => {
    const { shell, scene, session } = mount();
    session.state.money = 800;
    session.state.customers.push({
      id: 99,
      x: 360,
      y: 420,
      targetItem: "apple",
      state: "walking",
      timer: 0,
    });
    scene.update(0, 1000);
    expect(session.state.time).toBeGreaterThan(0);

    session.state.customers = [];
    scene.update(0, 1000);

    scene.restartLevel();
    expect(session.state.time).toBe(0);
    scene.nextLevel();
    expect(session.levelIndex).toBe(2);
    scene.setPaused(true);
    scene.setPaused(false);
    scene.update(0, 16);
    shell.destroy();
  });

  it("renders endless levels on a narrow canvas", () => {
    const { shell, scene, session } = mount();
    session.start(101);
    const scale = scene.scale as unknown as { width: number; height: number };
    scale.width = 360;
    scale.height = 640;
    scene.restartLevel();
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
    expect(() =>
      (scene as unknown as SceneInternals).toast("Stok Apel gagal: uang kurang atau rak penuh."),
    ).not.toThrow();
    shell.destroy();
  });
});
