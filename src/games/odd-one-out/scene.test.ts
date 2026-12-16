// @vitest-environment happy-dom
import { describe, expect, it, vi } from "vitest";

// happy-dom has no canvas, so Phaser is replaced by tiny drawing stubs. This
// exercises the scene's create/layout/render/hint/reveal/restart code paths.
vi.mock("phaser", () => {
  class Graphics {
    destroy(): void {}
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
    setScale(): this {
      return this;
    }
    setX(): this {
      return this;
    }
  }

  class TileSprite {
    destroy(): void {}
    setOrigin(): this {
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
    destroy(): void {}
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
    setWordWrapWidth(): this {
      return this;
    }
  }

  class Rectangle {
    destroy(): void {}
    setInteractive(): this {
      return this;
    }
    setScale(): this {
      return this;
    }
    on(): this {
      return this;
    }
  }

  class Container {
    destroy(): void {}
    setPosition(): this {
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
    tweens = { add: () => ({ stop: () => undefined }), killTweensOf: () => undefined };
    time = { now: 0 };
    scale = { width: 900, height: 640, on: () => undefined, off: () => undefined };
    input = {
      mouse: { disableContextMenu: () => undefined },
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
      Math: {
        Clamp: (value: number, min: number, max: number) => Math.max(min, Math.min(max, value)),
        DegToRad: (degrees: number) => (degrees * Math.PI) / 180,
      },
    },
  };
});

import { GameShell } from "../../shell/GameShell";
import { oddOneOutGame } from "./index";
import type { OddOneOutScene } from "./scene";

function makeShell(): GameShell {
  return new GameShell({
    title: oddOneOutGame.meta.name,
    chips: oddOneOutGame.meta.hud?.map((chip) => ({
      key: chip.key,
      label: chip.label,
      value: chip.initial,
    })),
    pad: oddOneOutGame.meta.pad ?? null,
  });
}

describe("odd-one-out scene", () => {
  it("creates, renders, hints, reveals and restarts without a canvas", () => {
    expect(oddOneOutGame.meta.pixelArt).toBe(true);
    const shell = makeShell();
    const game = oddOneOutGame.create({ shell });
    const scene = game.scenes[0] as OddOneOutScene | undefined;
    expect(scene).toBeDefined();
    if (!scene) return;

    scene.create();
    scene.update(0);

    scene.hint();
    scene.toggleXray();
    expect(scene.isXray()).toBe(true);
    scene.toggleXray();
    expect(scene.isXray()).toBe(false);

    scene.freezeCheat();
    expect(scene.isFrozen()).toBe(true);
    scene.addTimeCheat();
    scene.autoAnswer();
    scene.update(0);

    scene.restartLevel();
    scene.setPaused(true);
    scene.setPaused(false);
    scene.update(0);

    game.destroy();
    shell.destroy();
  });
});
