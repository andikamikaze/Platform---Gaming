// @vitest-environment happy-dom
import { beforeEach, describe, expect, it, vi } from "vitest";

// happy-dom has no canvas, so Phaser is replaced by tiny drawing stubs. This
// exercises the scene's create/layout/chat/ending/restart code paths.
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
    setDepth(): this {
      return this;
    }
    destroy(): void {}
  }

  class Text {
    width = 160;
    height = 18;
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
    setAlpha(): this {
      return this;
    }
    setWordWrapWidth(): this {
      return this;
    }
    destroy(): void {}
  }

  class Rectangle {
    input = null;
    setInteractive(): this {
      return this;
    }
    on(): this {
      return this;
    }
    setFillStyle(): this {
      return this;
    }
    destroy(): void {}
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
  }

  class Container {
    constructor(_x?: number, _y?: number) {}
    add(): this {
      return this;
    }
    removeAll(): this {
      return this;
    }
  }

  class Scene {
    add = {
      graphics: () => new Graphics(),
      text: () => new Text(),
      rectangle: () => new Rectangle(),
      tileSprite: () => new TileSprite(),
      container: () => new Container(),
    };
    textures = {
      exists: () => false,
      createCanvas: () => ({
        context: { fillStyle: "", fillRect: () => undefined },
        refresh: () => undefined,
      }),
    };
    time = {
      delayedCall: (_ms: number, callback: () => void) => {
        callback();
        return { remove: () => undefined };
      },
    };
    scale = { width: 900, height: 640, on: () => undefined, off: () => undefined };
    input = {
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
import { salahSambungGame } from "./index";
import type { SalahSambungScene } from "./scene";

function makeShell(): GameShell {
  return new GameShell({
    title: salahSambungGame.meta.name,
    chips: salahSambungGame.meta.hud?.map((chip) => ({
      key: chip.key,
      label: chip.label,
      value: chip.initial,
    })),
    pad: salahSambungGame.meta.pad ?? null,
  });
}

describe("salah-sambung scene", () => {
  beforeEach(() => localStorage.clear());

  it("creates, chats to an ending, restarts and advances without a canvas", () => {
    expect(salahSambungGame.meta.pixelArt).toBe(true);
    const shell = makeShell();
    const game = salahSambungGame.create({ shell });
    const scene = game.scenes[0] as SalahSambungScene | undefined;
    expect(scene).toBeDefined();
    if (!scene) return;

    scene.create();
    scene.update(0, 16);
    // Two ticks finish the opener's typing delay and reveal the first choices.
    scene.update(0, 500);
    scene.update(0, 500);

    // Level 1 safe path, mirroring session.test.ts.
    for (const index of [0, 0, 1, 0]) {
      scene.choose(index);
      scene.revealNow();
    }
    expect(scene.level.id).toBe(1);
    expect(shell.isDialogOpen("result")).toBe(true);

    scene.restartLevel();
    expect(shell.isDialogOpen("result")).toBe(false);
    scene.nextLevel();
    expect(scene.level.id).toBe(2);

    scene.setPaused(true);
    scene.setPaused(false);
    scene.update(0, 16);

    game.destroy();
    shell.destroy();
  });
});
