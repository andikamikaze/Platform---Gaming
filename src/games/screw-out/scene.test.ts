// @vitest-environment happy-dom
import { describe, expect, it, vi } from "vitest";

// happy-dom has no canvas, so Phaser is replaced by tiny drawing stubs. This
// exercises the scene's create/layout/render/cheat/restart code paths.
vi.mock("phaser", () => {
  class Graphics {
    setDepth(): this {
      return this;
    }
    setAlpha(): this {
      return this;
    }
    setPosition(): this {
      return this;
    }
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
    setPosition(): this {
      return this;
    }
    setWordWrapWidth(): this {
      return this;
    }
    setText(): this {
      return this;
    }
    setColor(): this {
      return this;
    }
  }

  class Zone {
    input = null;
    setInteractive(): this {
      return this;
    }
    on(): this {
      return this;
    }
  }

  class Container {
    x: number;
    y: number;
    constructor(x = 0, y = 0, _children?: unknown[]) {
      this.x = x;
      this.y = y;
    }
    add(): this {
      return this;
    }
    removeAll(): this {
      return this;
    }
    setPosition(x: number, y: number): this {
      this.x = x;
      this.y = y;
      return this;
    }
    setScale(): this {
      return this;
    }
    setVisible(): this {
      return this;
    }
    setAlpha(): this {
      return this;
    }
    setX(x: number): this {
      this.x = x;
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
    setPosition(): this {
      return this;
    }
    setSize(): this {
      return this;
    }
  }

  class Scene {
    add = {
      tileSprite: () => new TileSprite(),
      graphics: () => new Graphics(),
      container: (x?: number, y?: number) => new Container(x, y),
      text: () => new Text(),
      zone: () => new Zone(),
    };
    textures = {
      exists: () => false,
      createCanvas: () => ({
        context: { fillStyle: "", fillRect: () => undefined },
        refresh: () => undefined,
      }),
    };
    tweens = {
      add: () => ({ stop: () => undefined }),
      killAll: () => undefined,
      killTweensOf: () => undefined,
    };
    time = { delayedCall: () => ({ remove: () => undefined }) };
    scale = { width: 900, height: 640, on: () => undefined, off: () => undefined };
    input = {
      on: () => undefined,
      off: () => undefined,
      keyboard: {
        on: () => undefined,
        off: () => undefined,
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
import { screwOutGame } from "./index";
import type { ScrewOutScene } from "./scene";

function makeShell(): GameShell {
  return new GameShell({
    title: screwOutGame.meta.name,
    chips: screwOutGame.meta.hud?.map((chip) => ({
      key: chip.key,
      label: chip.label,
      value: chip.initial,
    })),
    pad: screwOutGame.meta.pad ?? null,
  });
}

describe("screw-out scene", () => {
  it("draws the pixel workbench, runs cheats and restarts without a canvas", () => {
    expect(screwOutGame.meta.pixelArt).toBe(true);
    const shell = makeShell();
    const game = screwOutGame.create({ shell });
    const scene = game.scenes[0] as ScrewOutScene | undefined;
    expect(scene).toBeDefined();
    if (!scene) return;

    scene.create();
    scene.update(0, 16);

    scene.startGame("solo", 1);
    scene.update(0, 16);
    expect(scene.session.phase).toBe("playing");
    expect(scene.session.panels.length).toBeGreaterThan(0);

    scene.hintCheat();
    scene.toggleFreezeCheat();
    scene.toggleAutoCheat();
    scene.toggleAutoCheat();
    scene.toggleXrayCheat();
    scene.addTimeCheat();
    scene.solveOneCheat();
    scene.popTopCheat();
    scene.emptyTrayCheat();

    scene.restartLevel();
    scene.nextLevel();
    scene.setPaused(true);
    scene.setPaused(false);
    scene.update(0, 16);
    scene.skipLevelCheat();
    scene.update(0, 16);

    game.destroy();
    shell.destroy();
  });
});
