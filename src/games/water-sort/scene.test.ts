// @vitest-environment happy-dom
import { describe, expect, it, vi } from "vitest";

// happy-dom has no canvas, so Phaser is replaced by tiny drawing stubs. This
// exercises the scene's create/layout/draw/pour/hint/restart code paths.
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
    setPosition(): this {
      return this;
    }
    destroy(): void {}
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
    setColor(): this {
      return this;
    }
    setFontSize(): this {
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
    setSize(): this {
      return this;
    }
  }

  class Container {
    x = 0;
    y = 0;
    constructor(_x?: number, _y?: number, _children?: unknown[]) {}
    setPosition(x: number, y: number): this {
      this.x = x;
      this.y = y;
      return this;
    }
    setAlpha(): this {
      return this;
    }
    add(): this {
      return this;
    }
    removeAll(): this {
      return this;
    }
    destroy(): void {}
  }

  class Scene {
    add = {
      graphics: () => new Graphics(),
      tileSprite: () => new TileSprite(),
      text: () => new Text(),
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
    tweens = {
      add: () => ({ stop: () => undefined }),
      killAll: () => undefined,
      killTweensOf: () => undefined,
    };
    time = { delayedCall: () => ({ remove: () => undefined }) };
    scale = { width: 900, height: 640, on: () => undefined, off: () => undefined };
    input = {
      keyboard: {
        on: () => undefined,
        off: () => undefined,
        removeAllListeners: () => undefined,
        addCapture: () => undefined,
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
import { waterSortGame } from "./index";
import type { WaterSortScene } from "./scene";

function makeShell(): GameShell {
  return new GameShell({
    title: waterSortGame.meta.name,
    chips: waterSortGame.meta.hud?.map((chip) => ({
      key: chip.key,
      label: chip.label,
      value: chip.initial,
    })),
    pad: waterSortGame.meta.pad ?? null,
  });
}

describe("water-sort scene", () => {
  it("creates, draws, pours, hints and restarts without a canvas", () => {
    expect(waterSortGame.meta.pixelArt).toBe(true);
    const shell = makeShell();
    const game = waterSortGame.create({ shell });
    const scene = game.scenes[0] as WaterSortScene | undefined;
    expect(scene).toBeDefined();
    if (!scene) return;

    scene.create();
    scene.update();

    // Pick up bottle 1 and pour it into bottle 2 through the scene's tap path.
    const internals = scene as unknown as { handleTap(index: number): void };
    internals.handleTap(0);
    internals.handleTap(1);
    scene.update();

    scene.undoMove();
    scene.hintCheat();
    scene.stepCheat();
    scene.extraBottleCheat();
    scene.tidyColorCheat();
    scene.restartLevel();
    scene.nextLevel();
    scene.skipLevelCheat();
    scene.nextLevel();
    scene.setPaused(true);
    scene.setPaused(false);
    scene.update();

    game.destroy();
    shell.destroy();
  });
});
