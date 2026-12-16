// @vitest-environment happy-dom
import { describe, expect, it, vi } from "vitest";

// happy-dom has no canvas, so Phaser is replaced by tiny drawing stubs. This
// exercises the scene's create/render/input/dialog code paths.
vi.mock("phaser", () => {
  class Graphics {
    setDepth(): this {
      return this;
    }
    setAngle(): this {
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
    constructor(_x?: number, _y?: number, _children?: unknown[]) {}
    setPosition(): this {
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

  class Text {
    width = 80;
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
    setColor(): this {
      return this;
    }
    setFontSize(): this {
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
      container: () => new Container(),
      zone: () => new Zone(),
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
      killAll: () => undefined,
      killTweensOf: () => undefined,
    };
    time = { delayedCall: () => ({ remove: () => undefined }) };
    scale = { width: 900, height: 640, on: () => undefined, off: () => undefined };
    input = {
      on: () => undefined,
      off: () => undefined,
      mouse: { disableContextMenu: () => undefined },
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
import { pipeConnectGame } from "./index";
import type { PipeConnectScene } from "./scene";

describe("pipe-connect scene", () => {
  it("creates, renders, toggles the hint and restarts without a canvas", () => {
    const shell = new GameShell({
      title: pipeConnectGame.meta.name,
      chips: pipeConnectGame.meta.hud?.map((chip) => ({
        key: chip.key,
        label: chip.label,
        value: chip.initial,
      })),
      pad: pipeConnectGame.meta.pad ?? null,
    });
    const game = pipeConnectGame.create({ shell });
    const scene = game.scenes[0] as PipeConnectScene | undefined;
    expect(scene).toBeDefined();
    if (!scene) return;

    scene.create();
    scene.update();

    scene.toggleHint();
    scene.toggleHint();
    scene.restartLevel();
    scene.nextLevel();
    scene.setPaused(true);
    scene.setPaused(false);
    scene.update();

    expect(pipeConnectGame.meta.pixelArt).toBe(true);

    game.destroy();
    shell.destroy();
  });
});
