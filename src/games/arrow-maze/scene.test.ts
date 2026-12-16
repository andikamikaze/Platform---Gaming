// @vitest-environment happy-dom
import { describe, expect, it, vi } from "vitest";

// happy-dom has no canvas, so Phaser is replaced by tiny drawing stubs. This
// exercises the scene's create/layout/draw/hint/cheat/restart code paths.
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
    setAlpha(): this {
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

  class Rectangle {
    width = 0;
    height = 0;
  }

  class Zone {
    input = { hitArea: new Rectangle() };
    setOrigin(): this {
      return this;
    }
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

  class Scene {
    add = {
      graphics: () => new Graphics(),
      tileSprite: () => new TileSprite(),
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
    tweens = { add: () => ({ stop: () => undefined }) };
    time = { delayedCall: () => ({ remove: () => undefined }) };
    scale = { width: 900, height: 640, on: () => undefined, off: () => undefined };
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
      Geom: { Rectangle },
      Math: { Clamp: (value: number, min: number, max: number) => Math.min(max, Math.max(min, value)) },
    },
  };
});

import { GameShell } from "../../shell/GameShell";
import { arrowMazeGame } from "./index";
import type { ArrowMazeScene } from "./scene";

function makeShell(): GameShell {
  return new GameShell({
    title: arrowMazeGame.meta.name,
    chips: arrowMazeGame.meta.hud?.map((chip) => ({
      key: chip.key,
      label: chip.label,
      value: chip.initial,
    })),
    pad: arrowMazeGame.meta.pad ?? null,
  });
}

describe("arrow-maze scene", () => {
  it("creates, draws, hints, runs cheats and restarts without a canvas", () => {
    expect(arrowMazeGame.meta.pixelArt).toBe(true);
    const shell = makeShell();
    const game = arrowMazeGame.create({ shell });
    const scene = game.scenes[0] as ArrowMazeScene | undefined;
    expect(scene).toBeDefined();
    if (!scene) return;

    scene.create();
    scene.update(0, 16);

    scene.hint();
    scene.toggleReveal();
    scene.toggleFreeze();
    scene.toggleSafe();
    scene.addTime();
    scene.update(0, 16);

    // Pull the best arrow straight out and let its flyer animate.
    scene.fireBest();
    scene.update(0, 40);
    scene.update(0, 400);

    scene.skipBoard();
    scene.restartLevel();
    scene.nextLevel();
    scene.update(0, 16);

    scene.setPaused(true);
    scene.setPaused(false);
    scene.update(0, 16);

    game.destroy();
    shell.destroy();
  });
});
