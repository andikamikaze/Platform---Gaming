// @vitest-environment happy-dom
import { describe, expect, it, vi } from "vitest";

// happy-dom has no canvas, so Phaser is replaced by tiny drawing stubs. This
// exercises the scene's create/layout/render/hint/input code paths.
vi.mock("phaser", () => {
  class Graphics {
    setDepth(): this {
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

  class Container {
    setDepth(): this {
      return this;
    }
    setPosition(): this {
      return this;
    }
    setVisible(): this {
      return this;
    }
  }

  class Rectangle {
    input = null;
    setDepth(): this {
      return this;
    }
    setInteractive(): this {
      return this;
    }
    on(): this {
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
    setDepth(): this {
      return this;
    }
    setText(): this {
      return this;
    }
    setFontSize(): this {
      return this;
    }
    setPosition(): this {
      return this;
    }
    setVisible(): this {
      return this;
    }
    setColor(): this {
      return this;
    }
    setWordWrapWidth(): this {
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

  class Scene {
    add = {
      graphics: () => new Graphics(),
      container: () => new Container(),
      rectangle: () => new Rectangle(),
      text: () => new Text(),
      tileSprite: () => new TileSprite(),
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
      killTweensOf: () => undefined,
      killAll: () => undefined,
    };
    time = { delayedCall: () => ({ remove: () => undefined }) };
    scale = { width: 900, height: 640, on: () => undefined, off: () => undefined };
    input = {
      keyboard: { on: () => undefined, off: () => undefined, removeAllListeners: () => undefined },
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
      Geom: { Rectangle: class {} },
    },
  };
});

import { GameShell } from "../../shell/GameShell";
import { snakesAndLaddersGame } from "./index";
import type { SnakesScene } from "./scene";

describe("snakes-and-ladders scene", () => {
  it("creates, draws, hints, toggles speed and restarts without a canvas", () => {
    expect(snakesAndLaddersGame.meta.pixelArt).toBe(true);
    const shell = new GameShell({
      title: snakesAndLaddersGame.meta.name,
      chips: snakesAndLaddersGame.meta.hud?.map((chip) => ({
        key: chip.key,
        label: chip.label,
        value: chip.initial,
      })),
      pad: snakesAndLaddersGame.meta.pad ?? null,
    });
    const game = snakesAndLaddersGame.create({ shell });
    const scene = game.scenes[0] as SnakesScene | undefined;
    expect(scene).toBeDefined();
    if (!scene) return;

    scene.create();
    scene.update();
    expect(scene.session.board.ladders.length).toBeGreaterThan(0);
    expect(scene.session.board.snakes.length).toBeGreaterThan(0);

    // Hint needs the human seat to be on turn; the opening seat is random.
    scene.session.turn = 0;
    scene.showHint();

    expect(scene.speedLabel).toBe("Chill");
    scene.toggleSpeed();
    expect(scene.speedLabel).toBe("Fast");
    scene.toggleSpeed();
    expect(scene.speedLabel).toBe("Chill");

    scene.restartLevel();
    scene.nextLevel();
    scene.setPaused(true);
    scene.setPaused(false);
    scene.update();

    game.destroy();
    shell.destroy();
  });
});
