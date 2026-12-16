// @vitest-environment happy-dom
import { describe, expect, it, vi } from "vitest";

// happy-dom has no canvas, so Phaser is replaced by tiny drawing stubs. This
// exercises the scene's create/layout/draw/flip/hint/restart code paths.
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
    setScale(): this {
      return this;
    }
  }

  class Container {
    constructor(_x?: number, _y?: number, _children?: unknown[]) {}
    setPosition(): this {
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
      Math: { Clamp: (value: number, min: number, max: number) => Math.min(max, Math.max(min, value)) },
    },
  };
});

import { GameShell } from "../../shell/GameShell";
import { pairsMemoryGame } from "./index";
import type { PairsMemoryScene } from "./scene";
import type { PairsMemorySession } from "./session";

function makeShell(): GameShell {
  return new GameShell({
    title: pairsMemoryGame.meta.name,
    chips: pairsMemoryGame.meta.hud?.map((chip) => ({
      key: chip.key,
      label: chip.label,
      value: chip.initial,
    })),
    pad: pairsMemoryGame.meta.pad ?? null,
  });
}

describe("pairs-memory scene", () => {
  it("creates, draws, flips, hints and restarts without a canvas", () => {
    expect(pairsMemoryGame.meta.pixelArt).toBe(true);
    const shell = makeShell();
    const game = pairsMemoryGame.create({ shell });
    const scene = game.scenes[0] as PairsMemoryScene | undefined;
    expect(scene).toBeDefined();
    if (!scene) return;

    scene.create();
    scene.update(0, 16);

    // Flip two cards through the scene's own input path, then let a miss close.
    const internals = scene as unknown as { flip(index: number): void; session: PairsMemorySession };
    internals.flip(0);
    internals.flip(1);
    scene.update(0, 800);

    scene.hint();
    scene.update(0, 1300);

    scene.togglePeek();
    expect(scene.isPeek()).toBe(true);
    scene.togglePeek();
    expect(scene.isPeek()).toBe(false);

    scene.toggleFreeze();
    expect(scene.isClockFrozen()).toBe(true);
    scene.toggleFreeze();
    expect(scene.isClockFrozen()).toBe(false);

    scene.matchPairCheat();
    scene.addTimeCheat();
    scene.resetMovesCheat();
    scene.update(0, 16);

    scene.restartLevel();
    scene.nextLevel();
    scene.update(0, 16);

    scene.setPaused(true);
    scene.setPaused(false);
    scene.update(0, 16);

    game.destroy();
    shell.destroy();
  });
});
