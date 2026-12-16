// @vitest-environment happy-dom
import { describe, expect, it, vi } from "vitest";

// happy-dom has no canvas, so Phaser is replaced by tiny drawing stubs. This
// exercises the yahtzee scene's create/render/input/session code paths.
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

  class Container {
    setDepth(): this {
      return this;
    }
    add(): this {
      return this;
    }
    removeAll(): this {
      return this;
    }
  }

  class Text {
    setOrigin(): this {
      return this;
    }
    setWordWrapWidth(): this {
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
      container: () => new Container(),
      graphics: () => new Graphics(),
      text: () => new Text(),
      zone: () => new Zone(),
      tileSprite: () => new TileSprite(),
    };
    tweens = { add: () => ({ stop: () => undefined }), killAll: () => undefined };
    time = {
      delayedCall: () => ({ remove: () => undefined }),
      addEvent: () => ({ remove: () => undefined }),
    };
    scale = { width: 900, height: 640, on: () => undefined, off: () => undefined };
    input = {
      on: () => undefined,
      off: () => undefined,
      keyboard: { on: () => undefined, off: () => undefined, removeAllListeners: () => undefined },
    };
    textures = { exists: () => false, createCanvas: () => null };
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
import { yahtzeeGame } from "./index";
import type { YahtzeeScene } from "./scene";

describe("yahtzee scene", () => {
  it("creates, renders, hints, cheats and restarts without a canvas", () => {
    const shell = new GameShell({
      title: yahtzeeGame.meta.name,
      chips: yahtzeeGame.meta.hud?.map((chip) => ({
        key: chip.key,
        label: chip.label,
        value: chip.initial,
      })),
      pad: yahtzeeGame.meta.pad ?? null,
    });
    const game = yahtzeeGame.create({ shell });
    const scene = game.scenes[0] as YahtzeeScene | undefined;
    expect(scene).toBeDefined();
    if (!scene) return;

    scene.create();
    scene.update();
    expect(scene.session.state).toBeTruthy();

    scene.showHint();
    scene.cheat("infinite");
    scene.cheat("off");
    scene.restartLevel();
    scene.nextLevel();
    scene.previousLevel();
    scene.setPaused(true);
    scene.setPaused(false);
    scene.update();

    expect(yahtzeeGame.meta.pixelArt).toBe(true);

    game.destroy();
    shell.destroy();
  });
});
