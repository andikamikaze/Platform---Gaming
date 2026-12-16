// @vitest-environment happy-dom
import { describe, expect, it, vi } from "vitest";

// happy-dom has no canvas, so Phaser is replaced by tiny drawing stubs. This
// exercises the sling-puck scene's create/draw/aim/restart code paths.
vi.mock("phaser", () => {
  class Stub {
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
    setScale(): this {
      return this;
    }
    add(): this {
      return this;
    }
    removeAll(): this {
      return this;
    }
    clear(): void {}
    fillStyle(): this {
      return this;
    }
    fillRect(): this {
      return this;
    }
  }

  class Scene {
    add = {
      graphics: () => new Stub(),
      container: () => new Stub(),
      text: () => new Stub(),
      tileSprite: () => new Stub(),
    };
    textures = {
      exists: () => false,
      createCanvas: () => ({
        context: { fillStyle: "", fillRect: () => undefined },
        refresh: () => undefined,
      }),
    };
    scale = { width: 960, height: 640, on: () => undefined, off: () => undefined };
    input = {
      on: () => undefined,
      off: () => undefined,
      mouse: { disableContextMenu: () => undefined },
      keyboard: { on: () => undefined, off: () => undefined },
    };
    cameras = { main: { setBackgroundColor: () => undefined } };
    events = { once: () => undefined };
    time = { delayedCall: () => ({ remove: () => undefined }) };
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
import { slingPuckGame } from "./index";
import type { SlingPuckScene } from "./scene";

describe("sling-puck scene", () => {
  it("creates, draws, toggles assists and restarts without a canvas", () => {
    expect(slingPuckGame.meta.pixelArt).toBe(true);
    const shell = new GameShell({
      title: slingPuckGame.meta.name,
      chips: slingPuckGame.meta.hud?.map((chip) => ({
        key: chip.key,
        label: chip.label,
        value: chip.initial,
      })),
      pad: slingPuckGame.meta.pad ?? null,
    });
    const game = slingPuckGame.create({ shell });
    const scene = game.scenes[0] as SlingPuckScene | undefined;
    expect(scene).toBeDefined();
    if (!scene) return;

    scene.create();
    scene.update(0, 16);
    const view = scene as unknown as { session: { pucks: unknown[]; phase: string } };
    expect(view.session.pucks).toHaveLength(10);

    scene.togglePerfectAim();
    scene.toggleSlow();
    scene.toggleFreeze();
    scene.togglePerfectAim();
    scene.toggleSlow();
    scene.toggleFreeze();
    scene.cheatSling();
    // Emptying the local half changes the score wells and ends the round.
    scene.cheatClear();
    scene.update(0, 16);
    expect(view.session.phase).toBe("over");

    scene.restartLevel();
    scene.nextLevel();
    scene.newLevel();
    scene.setPaused(true);
    scene.setPaused(false);
    scene.update(0, 16);

    game.destroy();
    shell.destroy();
  });
});
