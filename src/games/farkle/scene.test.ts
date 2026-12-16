// @vitest-environment happy-dom
import { describe, expect, it, vi } from "vitest";

// happy-dom has no canvas, so Phaser is replaced by tiny drawing stubs. This
// exercises the scene's create/render/dice/input/dialog code paths.
vi.mock("phaser", () => {
  class GameObject {
    input = null;
    setDepth(): this {
      return this;
    }
    setOrigin(): this {
      return this;
    }
    setPosition(): this {
      return this;
    }
    setSize(): this {
      return this;
    }
    setVisible(): this {
      return this;
    }
    setText(): this {
      return this;
    }
    setAlpha(): this {
      return this;
    }
    setWordWrapWidth(): this {
      return this;
    }
    setAlign(): this {
      return this;
    }
    setColor(): this {
      return this;
    }
    setInteractive(): this {
      return this;
    }
    on(): this {
      return this;
    }
    off(): this {
      return this;
    }
    add(): this {
      return this;
    }
    removeAll(): this {
      return this;
    }
  }

  class Graphics extends GameObject {
    clear(): this {
      return this;
    }
    fillStyle(): this {
      return this;
    }
    fillRect(): this {
      return this;
    }
    lineStyle(): this {
      return this;
    }
    strokeRect(): this {
      return this;
    }
  }

  class Container extends GameObject {}
  class Text extends GameObject {}
  class Zone extends GameObject {}
  class TileSprite extends GameObject {}

  class Scene {
    add = {
      container: () => new Container(),
      graphics: () => new Graphics(),
      text: () => new Text(),
      zone: () => new Zone(),
      tileSprite: () => new TileSprite(),
    };
    textures = { exists: () => true, createCanvas: () => null };
    tweens = {
      add: () => ({ stop: () => undefined }),
      killTweensOf: () => undefined,
      killAll: () => undefined,
    };
    time = { delayedCall: () => ({ remove: () => undefined }) };
    scale = { width: 900, height: 640, on: () => undefined, off: () => undefined };
    input = {
      on: () => undefined,
      off: () => undefined,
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
import { farkleGame } from "./index";
import type { FarkleScene } from "./scene";

describe("farkle scene", () => {
  it("creates, renders dice states, restarts and pauses without a canvas", () => {
    expect(farkleGame.meta.pixelArt).toBe(true);
    const shell = new GameShell({
      title: farkleGame.meta.name,
      chips: farkleGame.meta.hud?.map((chip) => ({
        key: chip.key,
        label: chip.label,
        value: chip.initial,
      })),
      pad: farkleGame.meta.pad ?? null,
    });
    const game = farkleGame.create({ shell });
    const scene = game.scenes[0] as FarkleScene | undefined;
    expect(scene).toBeDefined();
    if (!scene) return;

    scene.create();
    scene.update();
    expect(scene.session.state?.level.num).toBe(1);

    // Force a human select phase so the kept-die frame and pot well render.
    const state = scene.session.state;
    if (state) {
      state.turn = 0;
      state.phase = "select";
      state.dice = [1, 1, 1, 2, 5, 6];
      state.sel = [0, 1, 2];
      state.note = "Test table";
    }
    scene.session.cheat("turn500");

    // Farkle phase: dead faces with the crossed-out overlay.
    if (state) {
      state.phase = "farkle";
      state.dice = [2, 3, 4, 6, 6, 2];
      state.sel = [];
    }
    scene.session.cheat("score1000");

    // Roll with no dice on the table exercises the ghost slots.
    if (state) {
      state.turn = 0;
      state.phase = "roll";
      state.dice = [];
      state.sel = [];
    }
    scene.session.roll();

    scene.restartLevel();
    scene.nextLevel();
    scene.setPaused(true);
    scene.setPaused(false);
    scene.update();

    game.destroy();
    shell.destroy();
  });
});
