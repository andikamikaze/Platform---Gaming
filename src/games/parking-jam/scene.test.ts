// @vitest-environment happy-dom
import { describe, expect, it, vi } from "vitest";

// happy-dom has no canvas, so Phaser is replaced by tiny drawing stubs. This
// exercises the scene's create/layout/hint/escape/restart code paths.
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
    setPosition(): this {
      return this;
    }
    setText(): this {
      return this;
    }
    setAlpha(): this {
      return this;
    }
    setFontSize(): this {
      return this;
    }
    setColor(): this {
      return this;
    }
  }

  class Zone {
    setOrigin(): this {
      return this;
    }
    setInteractive(): this {
      return this;
    }
    on(): this {
      return this;
    }
    setSize(): this {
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
  }

  class Container {
    constructor(_x?: number, _y?: number, _children?: unknown[]) {}
    add(): this {
      return this;
    }
    removeAll(): this {
      return this;
    }
    setPosition(): this {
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
      zone: () => new Zone(),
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
    tweens = { add: () => ({ stop: () => undefined }), killTweensOf: () => undefined, killAll: () => undefined };
    time = { delayedCall: () => ({ remove: () => undefined }) };
    scale = { width: 900, height: 640, on: () => undefined, off: () => undefined };
    input = {
      on: () => undefined,
      off: () => undefined,
      keyboard: { on: () => undefined, addCapture: () => undefined, removeAllListeners: () => undefined },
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
import { parkingJamGame } from "./index";
import type { ParkingJamScene } from "./scene";
import type { ParkingJamSession } from "./session";

describe("parking-jam scene", () => {
  it("creates, hints, escapes and restarts without a canvas", () => {
    expect(parkingJamGame.meta.pixelArt).toBe(true);
    const shell = new GameShell({
      title: parkingJamGame.meta.name,
      chips: parkingJamGame.meta.hud?.map((chip) => ({
        key: chip.key,
        label: chip.label,
        value: chip.initial,
      })),
      pad: parkingJamGame.meta.pad ?? null,
    });
    const game = parkingJamGame.create({ shell });
    const scene = game.scenes[0] as ParkingJamScene | undefined;
    expect(scene).toBeDefined();
    if (!scene) return;

    scene.create();
    scene.update();
    const internals = scene as unknown as { session: ParkingJamSession };
    expect(internals.session.cars.length).toBeGreaterThan(0);

    scene.hintCheat();
    scene.undoMove();
    scene.autoCheat();
    expect(internals.session.moves).toBeGreaterThan(0);

    scene.restartLevel();
    expect(internals.session.moves).toBe(0);

    scene.escapeCheat();
    expect(internals.session.phase).toBe("won");
    scene.nextLevel();
    scene.setPaused(true);
    scene.setPaused(false);
    scene.update();

    game.destroy();
    shell.destroy();
  });
});
