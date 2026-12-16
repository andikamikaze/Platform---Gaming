// @vitest-environment happy-dom
import { describe, expect, it, vi } from "vitest";

// happy-dom has no canvas, so Phaser is replaced by tiny drawing stubs. This
// exercises the scene's create/layout/render/mark/restart code paths.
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
    constructor(_x?: number, _y?: number) {}
    add(): this {
      return this;
    }
    removeAll(): this {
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
    tweens = { add: () => ({ stop: () => undefined }), killAll: () => undefined };
    time = { delayedCall: () => ({ remove: () => undefined }) };
    scale = { width: 900, height: 640, on: () => undefined, off: () => undefined };
    input = {
      keyboard: { on: () => undefined, off: () => undefined, addCapture: () => undefined },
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
      Math: { Clamp: (value: number, min: number, max: number) => Math.min(max, Math.max(min, value)) },
    },
  };
});

import { GameShell } from "../../shell/GameShell";
import { nonogramGame } from "./index";
import type { NonogramScene } from "./scene";
import type { NonogramSession } from "./session";

function makeShell(): GameShell {
  return new GameShell({
    title: nonogramGame.meta.name,
    chips: nonogramGame.meta.hud?.map((chip) => ({
      key: chip.key,
      label: chip.label,
      value: chip.initial,
    })),
    pad: nonogramGame.meta.pad ?? null,
  });
}

describe("nonogram scene", () => {
  it("creates, renders, marks and restarts without a canvas", () => {
    expect(nonogramGame.meta.pixelArt).toBe(true);
    const shell = makeShell();
    const game = nonogramGame.create({ shell });
    const scene = game.scenes[0] as NonogramScene | undefined;
    expect(scene).toBeDefined();
    if (!scene) return;

    scene.create();
    scene.update();

    const internals = scene as unknown as {
      session: NonogramSession;
      actAtCursor(forceMark: boolean): void;
    };
    expect(internals.session.width).toBe(5);

    // Level 1 cell 0,0 is empty in the picture, so a fill counts a mistake.
    internals.actAtCursor(false);
    expect(internals.session.mistakes).toBe(1);

    // X mode marks cells instead of filling them.
    scene.toggleXMode();
    expect(internals.session.xMode).toBe(true);
    internals.actAtCursor(false);
    scene.toggleXMode();
    expect(internals.session.xMode).toBe(false);

    scene.hint();
    scene.completeRowCheat();
    scene.clearMistakesCheat();
    expect(internals.session.mistakes).toBe(0);
    scene.resetTimeCheat();

    scene.update();
    scene.solveCheat();
    expect(internals.session.phase).toBe("won");

    scene.restartLevel();
    expect(internals.session.phase).toBe("playing");
    scene.nextLevel();
    scene.setPaused(true);
    scene.setPaused(false);
    scene.update();

    game.destroy();
    shell.destroy();
  });
});
