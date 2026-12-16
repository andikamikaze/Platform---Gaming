// @vitest-environment happy-dom
import { describe, expect, it, vi } from "vitest";

// happy-dom has no canvas, so Phaser is replaced by tiny drawing stubs. This
// exercises the scene's create/layout/render/input/dialog code paths.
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
    setPosition(): this {
      return this;
    }
    setText(): this {
      return this;
    }
    setAlpha(): this {
      return this;
    }
  }

  class Image {
    width = 10;
    height = 10;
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
    setTexture(): this {
      return this;
    }
    setPosition(): this {
      return this;
    }
    setDisplaySize(): this {
      return this;
    }
    setScale(): this {
      return this;
    }
    setAngle(): this {
      return this;
    }
    setTint(): this {
      return this;
    }
    clearTint(): this {
      return this;
    }
    destroy(): void {}
  }

  class Container {
    setDepth(): this {
      return this;
    }
    add(): this {
      return this;
    }
    bringToTop(): this {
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
      graphics: () => new Graphics(),
      text: () => new Text(),
      image: () => new Image(),
      container: () => new Container(),
      tileSprite: () => new TileSprite(),
    };
    load = { image: () => undefined };
    textures = {
      exists: () => false,
      remove: () => undefined,
      addCanvas: () => undefined,
      get: () => null,
      createCanvas: () => null,
    };
    tweens = { add: () => ({ stop: () => undefined }) };
    time = { delayedCall: () => ({ remove: () => undefined }) };
    scale = { width: 900, height: 640, on: () => undefined, off: () => undefined };
    input = {
      on: () => undefined,
      off: () => undefined,
      keyboard: { on: () => undefined, off: () => undefined },
      mouse: { disableContextMenu: () => undefined },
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
import { jigsawPuzzleGame } from "./index";
import type { JigsawScene } from "./scene";

describe("jigsaw-puzzle scene", () => {
  it("creates, lays out, selects and restarts without a canvas", () => {
    expect(jigsawPuzzleGame.meta.pixelArt).toBe(true);

    const shell = new GameShell({
      title: jigsawPuzzleGame.meta.name,
      chips: jigsawPuzzleGame.meta.hud?.map((chip) => ({
        key: chip.key,
        label: chip.label,
        value: chip.initial,
      })),
      pad: jigsawPuzzleGame.meta.pad ?? null,
    });
    const game = jigsawPuzzleGame.create({ shell });
    const scene = game.scenes[0] as JigsawScene | undefined;
    expect(scene).toBeDefined();
    if (!scene) return;

    scene.create();
    scene.update();
    shell.hideDialog("preview");
    scene.update();

    scene.rotateSelected();
    scene.togglePeek();
    scene.togglePeek();
    scene.showHint();
    scene.straightenCheat();
    scene.placeOneCheat();
    scene.clearMissesCheat();
    scene.restartLevel();
    scene.nextLevel();
    scene.setPaused(true);
    scene.setPaused(false);
    scene.update();

    game.destroy();
    shell.destroy();
  });
});
