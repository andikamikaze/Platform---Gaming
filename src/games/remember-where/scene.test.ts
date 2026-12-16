// @vitest-environment happy-dom
import { describe, expect, it, vi } from "vitest";

// happy-dom has no canvas, so Phaser is replaced by tiny drawing stubs. This
// exercises the scene's create/layout/render/place/restart code paths.
vi.mock("phaser", () => {
  class Graphics {
    setScale(): this {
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

  class Text {
    setOrigin(): this {
      return this;
    }
    setPosition(): this {
      return this;
    }
    setText(): this {
      return this;
    }
    setFontSize(): this {
      return this;
    }
    setAlpha(): this {
      return this;
    }
    setDepth(): this {
      return this;
    }
  }

  class Rectangle {
    input = null;
    setInteractive(): this {
      return this;
    }
    on(): this {
      return this;
    }
    setSize(): this {
      return this;
    }
  }

  class Container {
    x = 0;
    y = 0;
    add(): this {
      return this;
    }
    destroy(): void {}
    setPosition(x: number, y: number): this {
      this.x = x;
      this.y = y;
      return this;
    }
    setX(x: number): this {
      this.x = x;
      return this;
    }
    setInteractive(): this {
      return this;
    }
    on(): this {
      return this;
    }
    setScale(): this {
      return this;
    }
    setVisible(): this {
      return this;
    }
    bringToTop(): this {
      return this;
    }
  }

  class GeomRectangle {
    constructor(_x = 0, _y = 0, _w = 0, _h = 0) {}
    setTo(): void {}
    setSize(): void {}
    static Contains(): boolean {
      return false;
    }
  }

  class Scene {
    add = {
      graphics: () => new Graphics(),
      tileSprite: () => new TileSprite(),
      text: () => new Text(),
      rectangle: () => new Rectangle(),
      container: () => new Container(),
    };
    textures = {
      exists: () => false,
      createCanvas: () => ({
        context: { fillStyle: "", fillRect: () => undefined },
        refresh: () => undefined,
      }),
    };
    tweens = { add: () => ({ stop: () => undefined }) };
    time = { delayedCall: () => ({ remove: () => undefined }) };
    scale = { width: 900, height: 640, on: () => undefined, off: () => undefined };
    input = {
      setDraggable: () => undefined,
      keyboard: { on: () => undefined, off: () => undefined, removeAllListeners: () => undefined },
    };
    cameras = { main: { setBackgroundColor: () => undefined } };
    events = { once: () => undefined };

    constructor(_key?: string) {}
  }

  return {
    default: {
      Scene,
      Scenes: { Events: { SHUTDOWN: "shutdown" } },
      Geom: { Rectangle: GeomRectangle },
    },
  };
});

import { GameShell } from "../../shell/GameShell";
import { rememberWhereGame } from "./index";
import type { RememberWhereScene } from "./scene";

describe("remember-where scene", () => {
  it("creates, draws the memory grid, places a shape and restarts without a canvas", () => {
    expect(rememberWhereGame.meta.pixelArt).toBe(true);
    const shell = new GameShell({
      title: rememberWhereGame.meta.name,
      chips: rememberWhereGame.meta.hud?.map((chip) => ({
        key: chip.key,
        label: chip.label,
        value: chip.initial,
      })),
      pad: rememberWhereGame.meta.pad ?? null,
    });
    const game = rememberWhereGame.create({ shell });
    const scene = game.scenes[0] as RememberWhereScene | undefined;
    expect(scene).toBeDefined();
    if (!scene) return;

    scene.create();
    scene.update();
    expect(scene.session.phase).toBe("lobby");

    vi.useFakeTimers();
    try {
      scene.startRun("solo");
      expect(scene.session.phase).toBe("memorize");
      const round = scene.session.round;
      expect(round?.grid).toBe(3);

      // The memorize clock runs on Date.now, so advance the fake clock.
      vi.advanceTimersByTime(8000);
      scene.update();
      expect(scene.session.phase).toBe("pick");

      const first = round?.objects[0];
      if (first) {
        expect(scene.session.place(first.id, first.cell)).toBe(true);
        expect(scene.session.found).toBe(1);
      }

      scene.toggleCheat("xray");
      scene.addLife();
      scene.hint();
      scene.skipRound();
      expect(scene.session.phase).toBe("clear");

      scene.restartRun();
      expect(scene.session.phase).toBe("memorize");
    } finally {
      vi.useRealTimers();
    }

    scene.setPaused(true);
    scene.setPaused(false);
    scene.update();

    game.destroy();
    shell.destroy();
  });
});
