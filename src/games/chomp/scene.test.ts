// @vitest-environment happy-dom
import { describe, expect, it, vi } from "vitest";

// happy-dom has no canvas, so Phaser is replaced by tiny drawing stubs. This
// exercises the scene's create/layout/render/input/dialog code paths.
vi.mock("phaser", () => {
  class Graphics {
    setDepth(): this {
      return this;
    }
    setPosition(): this {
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
    add(): this {
      return this;
    }
    removeAll(): this {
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

  class Text {
    width = 40;
    height = 12;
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
  }

  class Scene {
    add = {
      graphics: () => new Graphics(),
      container: () => new Container(),
      tileSprite: () => new TileSprite(),
      text: () => new Text(),
    };
    tweens = { add: () => ({ stop: () => undefined }), killAll: () => undefined };
    time = { delayedCall: () => ({ remove: () => undefined }) };
    textures = { exists: () => true };
    scale = { width: 900, height: 640, on: () => undefined, off: () => undefined };
    input = {
      on: () => undefined,
      off: () => undefined,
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
      Math: { Clamp: (value: number, min: number, max: number) => Math.max(min, Math.min(max, value)) },
    },
  };
});

import { GameShell } from "../../shell/GameShell";
import { chompGame } from "./index";
import type { ChompScene } from "./scene";

describe("chomp scene", () => {
  it("creates, renders, previews, bites and restarts without a canvas", () => {
    expect(chompGame.meta.pixelArt).toBe(true);

    const shell = new GameShell({
      title: chompGame.meta.name,
      chips: chompGame.meta.hud?.map((chip) => ({
        key: chip.key,
        label: chip.label,
        value: chip.initial,
      })),
      pad: chompGame.meta.pad ?? null,
    });
    const game = chompGame.create({ shell });
    const scene = game.scenes[0] as ChompScene | undefined;
    expect(scene).toBeDefined();
    if (!scene) return;

    scene.create();
    scene.update();
    expect(scene.session.widths.length).toBeGreaterThan(0);

    scene.hintCheat();
    scene.autoCheat();
    scene.update();
    scene.undoCheat();

    scene.toggleMode();
    scene.toggleDifficulty();
    scene.restartLevel();
    scene.nextLevel();
    scene.prevLevel();
    scene.setPaused(true);
    scene.setPaused(false);
    scene.update();

    game.destroy();
    shell.destroy();
  });
});
