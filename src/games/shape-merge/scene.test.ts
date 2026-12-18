// @vitest-environment happy-dom
import { describe, expect, it, vi } from "vitest";

// happy-dom has no canvas, so Phaser is replaced by tiny drawing stubs. This
// exercises the scene's create/layout/render/merge-burst/restart code paths.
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
    setPosition(): this {
      return this;
    }
    setVisible(): this {
      return this;
    }
    setAlpha(): this {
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
    setAlpha(): this {
      return this;
    }
    destroy(): void {}
  }

  class Rectangle {
    setOrigin(): this {
      return this;
    }
    destroy(): void {}
  }

  class Container {
    constructor(_x?: number, _y?: number, _children?: unknown[]) {}
    add(): this {
      return this;
    }
    setPosition(): this {
      return this;
    }
    setScale(): this {
      return this;
    }
    setAlpha(): this {
      return this;
    }
    setVisible(): this {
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
    tweens = { add: () => ({ stop: () => undefined }) };
    time = { delayedCall: () => ({ remove: () => undefined }) };
    scale = { width: 900, height: 640, on: () => undefined, off: () => undefined };
    input = {
      on: () => undefined,
      off: () => undefined,
      removeAllListeners: () => undefined,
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
import { shapeMergeGame } from "./index";
import type { ShapeMergeScene } from "./scene";
import type { ShapeMergeSession } from "./session";
import type { Piece } from "./logic";

function makeShell(): GameShell {
  return new GameShell({
    title: shapeMergeGame.meta.name,
    chips: shapeMergeGame.meta.hud?.map((chip) => ({
      key: chip.key,
      label: chip.label,
      value: chip.initial,
    })),
    pad: shapeMergeGame.meta.pad ?? null,
  });
}

describe("shape-merge scene", () => {
  it("creates, draws, bursts and restarts without a canvas", () => {
    expect(shapeMergeGame.meta.pixelArt).toBe(true);
    const shell = makeShell();
    const game = shapeMergeGame.create({ shell });
    const scene = game.scenes[0] as ShapeMergeScene | undefined;
    expect(scene).toBeDefined();
    if (!scene) return;

    scene.create();
    scene.update(0, 16);

    const session = (scene as unknown as { session: ShapeMergeSession }).session;
    expect(session.dropAt(260)).toBe(true);
    for (let step = 0; step < 20; step += 1) scene.update(step * 16, 16);
    expect(session.pieces.length).toBeGreaterThan(0);

    // Hint finds the matching resting piece and blinks the merge mark.
    scene.showHint();

    // A spawned merge piece draws its stepped ring, shards and score pop.
    const spawned: Piece = {
      id: 999,
      shape: 1,
      x: 260,
      y: 360,
      vx: 0,
      vy: 0,
      age: 1,
      aboveT: 0,
      pop: true,
    };
    session.pieces.push(spawned);
    scene.update(400, 16);

    scene.setNextShape(3);
    scene.toggleLowGravity();
    scene.toggleShield();
    expect(scene.cheatState()).toEqual({ override: 3, lowGrav: true, shield: true });
    scene.clearAboveLine();
    scene.clearArena();
    scene.winNow();

    scene.restartLevel();
    scene.nextLevel();
    scene.setPaused(true);
    scene.setPaused(false);
    scene.update(500, 16);

    game.destroy();
    shell.destroy();
  });
});
