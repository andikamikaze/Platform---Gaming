// @vitest-environment happy-dom
import { describe, expect, it, vi } from "vitest";

// happy-dom has no canvas, so Phaser is replaced by tiny drawing stubs. This
// exercises the scene's create/layout/draw/hint/restart code paths.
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
    setInteractive(): this {
      return this;
    }
    on(): this {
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
    setPosition(): this {
      return this;
    }
    setText(): this {
      return this;
    }
    setFontSize(): this {
      return this;
    }
    setVisible(): this {
      return this;
    }
    setAlpha(): this {
      return this;
    }
  }

  class Container {
    x = 0;
    y = 0;
    scaleX = 1;
    constructor(_x?: number, _y?: number, _children?: unknown[]) {}
    add(): this {
      return this;
    }
    setDepth(): this {
      return this;
    }
    setPosition(): this {
      return this;
    }
    setScale(): this {
      return this;
    }
    setAlpha(): this {
      return this;
    }
    setX(): this {
      return this;
    }
    setY(): this {
      return this;
    }
    destroy(): void {}
  }

  class Scene {
    add = {
      graphics: () => new Graphics(),
      tileSprite: () => new TileSprite(),
      text: () => new Text(),
      container: () => new Container(),
    };
    textures = {
      exists: () => false,
      createCanvas: () => ({
        context: { fillStyle: "", fillRect: () => undefined },
        refresh: () => undefined,
      }),
    };
    tweens = { add: () => ({ stop: () => undefined }), killTweensOf: () => undefined };
    time = { delayedCall: () => ({ remove: () => undefined }) };
    scale = { width: 900, height: 640, on: () => undefined, off: () => undefined };
    input = { keyboard: { on: () => undefined, removeAllListeners: () => undefined } };
    cameras = { main: { setBackgroundColor: () => undefined } };
    events = { once: () => undefined };
    scene = { pause: () => undefined, resume: () => undefined };

    constructor(_key?: string) {}
  }

  return {
    default: {
      Scene,
      Scenes: { Events: { SHUTDOWN: "shutdown" } },
      Geom: {
        Rectangle: class {
          static Contains = (): boolean => true;
        },
      },
    },
  };
});

import { GameShell } from "../../shell/GameShell";
import { mahjongGame } from "./index";
import type { MahjongScene } from "./scene";

function makeShell(): GameShell {
  return new GameShell({
    title: mahjongGame.meta.name,
    chips: mahjongGame.meta.hud?.map((chip) => ({
      key: chip.key,
      label: chip.label,
      value: chip.initial,
    })),
    pad: mahjongGame.meta.pad ?? null,
  });
}

describe("mahjong scene", () => {
  it("creates, draws, hints, shuffles and restarts without a canvas", () => {
    expect(mahjongGame.meta.pixelArt).toBe(true);
    const shell = makeShell();
    const game = mahjongGame.create({ shell });
    const scene = game.scenes[0] as MahjongScene | undefined;
    expect(scene).toBeDefined();
    if (!scene) return;

    scene.create();
    scene.update();

    scene.toggleRevealCheat();
    expect(scene.revealEnabled).toBe(true);
    scene.toggleRevealCheat();
    expect(scene.revealEnabled).toBe(false);

    scene.toggleInfiniteCheat();
    expect(scene.infiniteEnabled).toBe(true);

    scene.hintCheat();
    scene.shuffleCheat();
    scene.update();

    scene.restartLevel();
    scene.nextLevel();
    scene.update();

    scene.setPaused(true);
    scene.setPaused(false);
    scene.update();

    game.destroy();
    shell.destroy();
  });
});
