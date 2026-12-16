// @vitest-environment happy-dom
import { describe, expect, it, vi } from "vitest";

// happy-dom has no canvas, so Phaser is replaced by tiny drawing stubs. This
// exercises the scene's create/layout/render/tray/hint/restart code paths.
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
    setPosition(): this {
      return this;
    }
    setSize(): this {
      return this;
    }
    setDepth(): this {
      return this;
    }
  }

  class Text {
    width = 0;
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
    setVisible(): this {
      return this;
    }
    setAlpha(): this {
      return this;
    }
    setDepth(): this {
      return this;
    }
    setStroke(): this {
      return this;
    }
  }

  class Rectangle {
    input = null;
    x = 0;
    y = 0;
    setInteractive(): this {
      return this;
    }
    on(): this {
      return this;
    }
    setScale(): this {
      return this;
    }
    setName(): this {
      return this;
    }
    setDepth(): this {
      return this;
    }
    destroy(): void {}
  }

  class Container {
    x = 0;
    y = 0;
    constructor(_x?: number, _y?: number, _children?: unknown[]) {}
    add(): this {
      return this;
    }
    setPosition(): this {
      return this;
    }
    setDepth(): this {
      return this;
    }
    setAlpha(): this {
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
    tweens = { add: () => ({ stop: () => undefined }), killTweensOf: () => undefined };
    time = { delayedCall: () => ({ remove: () => undefined }) };
    scale = { width: 900, height: 640, on: () => undefined, off: () => undefined };
    input = {
      keyboard: { on: () => undefined, off: () => undefined },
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
import { tripleGame } from "./index";
import type { TripleScene } from "./scene";

describe("triple scene", () => {
  it("creates, renders, hints, cheats and restarts without a canvas", () => {
    expect(tripleGame.meta.pixelArt).toBe(true);
    const shell = new GameShell({
      title: tripleGame.meta.name,
      chips: tripleGame.meta.hud?.map((chip) => ({
        key: chip.key,
        label: chip.label,
        value: chip.initial,
      })),
      pad: tripleGame.meta.pad ?? null,
    });
    const game = tripleGame.create({ shell });
    const scene = game.scenes[0] as TripleScene | undefined;
    expect(scene).toBeDefined();
    if (!scene) return;

    scene.create();
    shell.hideDialog("help");
    scene.update(0, 16);

    scene.hint();
    scene.addNoSet();
    scene.cheatTime();
    scene.cheatStrike();
    scene.cheatReveal();

    scene.restartLevel();
    scene.nextLevel();
    scene.setPaused(true);
    scene.setPaused(false);
    scene.update(0, 16);

    expect(shell.isDialogOpen()).toBe(false);
    game.destroy();
    shell.destroy();
  });
});
