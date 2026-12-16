// @vitest-environment happy-dom
import { describe, expect, it, vi } from "vitest";

// happy-dom has no canvas, so Phaser is replaced by tiny drawing stubs. This
// exercises the scene's create/layout/render/hint/restart code paths.
vi.mock("phaser", () => {
  class Graphics {
    setAlpha(): this {
      return this;
    }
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
    setWordWrapWidth(): this {
      return this;
    }
  }

  class Rectangle {
    setInteractive(): this {
      return this;
    }
    on(): this {
      return this;
    }
    setPosition(): this {
      return this;
    }
    setScale(): this {
      return this;
    }
  }

  class Container {
    x = 0;
    constructor(_x?: number, _y?: number, _children?: unknown[]) {}
    setPosition(): this {
      return this;
    }
    setX(): this {
      return this;
    }
    setAlpha(): this {
      return this;
    }
    setScale(): this {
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
      on: () => undefined,
      off: () => undefined,
      keyboard: { on: () => undefined, off: () => undefined },
      mouse: { disableContextMenu: () => undefined },
    };
    cameras = { main: { setBackgroundColor: () => undefined } };
    events = { once: () => undefined };
    children = { bringToTop: () => undefined };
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
import { foodMatchSwipeGame } from "./index";
import type { FoodMatchSwipeScene } from "./scene";
import type { FoodMatchSession } from "./session";

function makeShell(): GameShell {
  return new GameShell({
    title: foodMatchSwipeGame.meta.name,
    chips: foodMatchSwipeGame.meta.hud?.map((chip) => ({
      key: chip.key,
      label: chip.label,
      value: chip.initial,
    })),
    pad: foodMatchSwipeGame.meta.pad ?? null,
  });
}

describe("food match swipe scene", () => {
  it("creates, hints, cheats and restarts without a canvas", () => {
    expect(foodMatchSwipeGame.meta.pixelArt).toBe(true);
    const shell = makeShell();
    const game = foodMatchSwipeGame.create({ shell });
    const scene = game.scenes[0] as FoodMatchSwipeScene | undefined;
    expect(scene).toBeDefined();
    if (!scene) return;

    scene.create();
    scene.update();

    const internals = scene as unknown as { session: FoodMatchSession };
    expect(internals.session.board).toHaveLength(7);

    scene.hint();
    scene.cheatMoves();
    scene.cheatGoal();
    scene.cheatUnlimited();
    scene.cheatShuffle();
    scene.update();

    scene.restartLevel();
    scene.nextLevel();
    scene.setPaused(true);
    scene.setPaused(false);
    scene.update();
    scene.cheatWin();

    game.destroy();
    shell.destroy();
  });
});
