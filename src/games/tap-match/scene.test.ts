// @vitest-environment happy-dom
import { describe, expect, it, vi } from "vitest";

// happy-dom has no canvas, so Phaser is replaced by tiny drawing stubs. This
// exercises the scene's create/layout/draw/tap/hint/cheat/restart code paths.
vi.mock("phaser", () => {
  class Graphics {
    setDepth(): this {
      return this;
    }
    setVisible(): this {
      return this;
    }
    setAlpha(): this {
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
    setDepth(): this {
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
    setVisible(): this {
      return this;
    }
    destroy(): void {}
  }

  class Rectangle {
    setInteractive(): this {
      return this;
    }
    on(): this {
      return this;
    }
    setScale(): this {
      return this;
    }
  }

  class Container {
    constructor(_x?: number, _y?: number, _children?: unknown[]) {}
    setDepth(): this {
      return this;
    }
    setPosition(): this {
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
    children = { bringToTop: () => undefined };
    cameras = { main: { setBackgroundColor: () => undefined } };
    events = { once: () => undefined };
    scene = { pause: () => undefined, resume: () => undefined };

    constructor(_key?: string) {}
  }

  return {
    default: {
      Scene,
      Scenes: { Events: { SHUTDOWN: "shutdown" } },
      Math: { Clamp: (value: number, min: number, max: number) => Math.min(max, Math.max(min, value)) },
    },
  };
});

import { GameShell } from "../../shell/GameShell";
import { tapMatchGame } from "./index";
import { allGroups } from "./logic";
import type { TapMatchScene } from "./scene";
import type { TapMatchSession } from "./session";

function makeShell(): GameShell {
  return new GameShell({
    title: tapMatchGame.meta.name,
    chips: tapMatchGame.meta.hud?.map((chip) => ({
      key: chip.key,
      label: chip.label,
      value: chip.initial,
    })),
    pad: tapMatchGame.meta.pad ?? null,
  });
}

describe("tap-match scene", () => {
  it("creates, draws, taps a group, hints and restarts without a canvas", () => {
    expect(tapMatchGame.meta.pixelArt).toBe(true);
    const shell = makeShell();
    const game = tapMatchGame.create({ shell });
    const scene = game.scenes[0] as TapMatchScene | undefined;
    expect(scene).toBeDefined();
    if (!scene) return;

    scene.create();
    scene.update();

    // Tap a real group through the scene's own input path.
    const internals = scene as unknown as {
      session: TapMatchSession;
      tapCell(r: number, c: number): void;
    };
    const group = allGroups(internals.session.board)[0];
    const first = group?.[0];
    if (first) internals.tapCell(first[0], first[1]);

    scene.hint();
    scene.update();

    scene.addPointsCheat();
    scene.addMovesCheat();
    scene.shuffleCheat();
    scene.paintCheat();
    scene.winCheat();

    scene.restartLevel();
    scene.nextLevel();
    scene.setPaused(true);
    scene.setPaused(false);
    scene.update();

    game.destroy();
    shell.destroy();
  });
});
