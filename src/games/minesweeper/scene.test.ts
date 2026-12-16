// @vitest-environment happy-dom
import { describe, expect, it, vi } from "vitest";

// happy-dom has no canvas, so Phaser is replaced by tiny drawing stubs. This
// exercises the minesweeper scene's create/layout/draw/reveal/flag/hint paths.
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
    setText(): this {
      return this;
    }
    setColor(): this {
      return this;
    }
    setFontSize(): this {
      return this;
    }
    setPosition(): this {
      return this;
    }
    destroy(): void {}
  }

  class Zone {
    input = null;
    setOrigin(): this {
      return this;
    }
    setInteractive(): this {
      return this;
    }
    setDepth(): this {
      return this;
    }
    on(): this {
      return this;
    }
    setPosition(): this {
      return this;
    }
    setSize(): this {
      return this;
    }
    destroy(): void {}
  }

  class Scene {
    add = {
      graphics: () => new Graphics(),
      tileSprite: () => new TileSprite(),
      text: () => new Text(),
      zone: () => new Zone(),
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
      mouse: { disableContextMenu: () => undefined },
      keyboard: {
        on: () => undefined,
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
      Geom: { Rectangle: class {} },
      Math: { Clamp: (value: number, min: number, max: number) => Math.min(max, Math.max(min, value)) },
    },
  };
});

import { GameShell } from "../../shell/GameShell";
import { minesweeperGame } from "./index";
import type { MinesweeperScene } from "./scene";

function makeShell(): GameShell {
  return new GameShell({
    title: minesweeperGame.meta.name,
    chips: minesweeperGame.meta.hud?.map((chip) => ({
      key: chip.key,
      label: chip.label,
      value: chip.initial,
    })),
    pad: minesweeperGame.meta.pad ?? null,
  });
}

describe("minesweeper scene", () => {
  it("creates, draws, reveals, flags, hints and restarts without a canvas", () => {
    expect(minesweeperGame.meta.pixelArt).toBe(true);
    const shell = makeShell();
    const game = minesweeperGame.create({ shell });
    const scene = game.scenes[0] as MinesweeperScene | undefined;
    expect(scene).toBeDefined();
    if (!scene) return;

    scene.create();
    scene.update();

    // Drive the scene's own cell actions: the first reveal is always safe.
    const internals = scene as unknown as {
      tapAt(x: number, y: number): void;
      flagAt(x: number, y: number): void;
    };
    internals.tapAt(4, 4);
    expect(scene.session.phase).toBe("playing");
    internals.flagAt(0, 0);
    internals.tapAt(0, 0);

    scene.hint();
    scene.update();

    scene.toggleXray();
    expect(scene.xrayOn).toBe(true);
    scene.toggleXray();
    expect(scene.xrayOn).toBe(false);
    scene.toggleFreeze();
    expect(scene.freezeOn).toBe(true);
    scene.toggleFreeze();
    expect(scene.freezeOn).toBe(false);

    scene.flagAll();
    scene.revealAll();
    expect(scene.session.phase).toBe("won");

    scene.restartLevel();
    scene.nextLevel();
    scene.prevLevel();
    scene.update();

    scene.setPaused(true);
    scene.setPaused(false);
    scene.update();

    game.destroy();
    shell.destroy();
  });
});
