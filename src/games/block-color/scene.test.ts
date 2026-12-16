// @vitest-environment happy-dom
import { describe, expect, it, vi } from "vitest";

// happy-dom has no canvas, so Phaser is replaced by tiny drawing stubs. This
// exercises the scene's create/layout/render/tray/hint/cheat/restart paths.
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
    setPosition(): this {
      return this;
    }
    setText(): this {
      return this;
    }
    setAlpha(): this {
      return this;
    }
    setFontSize(): this {
      return this;
    }
  }

  class Rectangle {
    setDepth(): this {
      return this;
    }
    setVisible(): this {
      return this;
    }
    destroy(): void {}
  }

  class Container {
    constructor(_x?: number, _y?: number) {}
    add(): this {
      return this;
    }
    removeAll(): this {
      return this;
    }
    setDepth(): this {
      return this;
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
      on: () => undefined,
      off: () => undefined,
      mouse: { disableContextMenu: () => undefined },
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
    },
  };
});

import { GameShell } from "../../shell/GameShell";
import { colorBlockGame } from "./index";
import type { ColorBlockScene } from "./scene";

function makeShell(): GameShell {
  return new GameShell({
    title: colorBlockGame.meta.name,
    chips: colorBlockGame.meta.hud?.map((chip) => ({
      key: chip.key,
      label: chip.label,
      value: chip.initial,
    })),
    pad: colorBlockGame.meta.pad ?? null,
  });
}

describe("block-color scene", () => {
  it("creates, renders, hints, cheats and restarts without a canvas", () => {
    expect(colorBlockGame.meta.pixelArt).toBe(true);
    const shell = makeShell();
    const game = colorBlockGame.create({ shell });
    const scene = game.scenes[0] as ColorBlockScene | undefined;
    expect(scene).toBeDefined();
    if (!scene) return;

    scene.create();
    scene.update();

    scene.hint();
    scene.rotateSelected(1);
    scene.rotateSelected(-1);

    scene.cheatEasy();
    scene.cheatScore();
    scene.cheatReroll();
    scene.cheatBest();
    scene.cheatWipe();

    scene.restartLevel();
    scene.nextLevel();
    scene.setPaused(true);
    scene.setPaused(false);
    scene.update();

    game.destroy();
    shell.destroy();
  });
});
