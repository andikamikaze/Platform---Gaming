// @vitest-environment happy-dom
import { describe, expect, it, vi } from "vitest";

// happy-dom has no canvas, so Phaser is replaced by tiny drawing stubs. This
// exercises the scene's create/layout/draw/palette/route/hint/win code paths.
vi.mock("phaser", () => {
  class Graphics {
    setDepth(): this {
      return this;
    }
    setAlpha(): this {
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
    setDepth(): this {
      return this;
    }
    setVisible(): this {
      return this;
    }
    setAlpha(): this {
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

  class Rectangle {
    setOrigin(): this {
      return this;
    }
    destroy(): void {}
  }

  class Container {
    constructor(_x?: number, _y?: number, _children?: unknown[]) {}
    setDepth(): this {
      return this;
    }
    setPosition(): this {
      return this;
    }
    destroy(): void {}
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
    tweens = {
      add: () => ({ stop: () => undefined }),
      killTweensOf: () => undefined,
    };
    time = { delayedCall: () => ({ remove: () => undefined }) };
    scale = { width: 900, height: 640, on: () => undefined, off: () => undefined };
    input = {
      on: () => undefined,
      off: () => undefined,
      mouse: { disableContextMenu: () => undefined },
      keyboard: { on: () => undefined, addCapture: () => undefined, removeAllListeners: () => undefined },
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
import { blockPaintGame } from "./index";
import type { BlockPaintScene } from "./scene";

function makeShell(): GameShell {
  return new GameShell({
    title: blockPaintGame.meta.name,
    chips: blockPaintGame.meta.hud?.map((chip) => ({
      key: chip.key,
      label: chip.label,
      value: chip.initial,
    })),
    pad: blockPaintGame.meta.pad ?? null,
  });
}

describe("block-paint scene", () => {
  it("creates, draws, hints, routes, paints and restarts without a canvas", () => {
    expect(blockPaintGame.meta.pixelArt).toBe(true);
    const shell = makeShell();
    const game = blockPaintGame.create({ shell });
    const scene = game.scenes[0] as BlockPaintScene | undefined;
    expect(scene).toBeDefined();
    if (!scene) return;

    scene.create();
    scene.update();

    scene.hintCheat();
    scene.toggleRouteCheat();
    expect(scene.routeVisible).toBe(true);
    scene.toggleRouteCheat();
    expect(scene.routeVisible).toBe(false);

    scene.bestMoveCheat();
    scene.paintCheat();
    scene.paintAllCheat();
    scene.update();

    scene.restartLevel();
    scene.nextLevel();
    scene.skipCheat();
    scene.setPaused(true);
    scene.setPaused(false);
    scene.update();

    game.destroy();
    shell.destroy();
  });
});
