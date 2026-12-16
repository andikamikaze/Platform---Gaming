// @vitest-environment happy-dom
import { describe, expect, it, vi } from "vitest";

// happy-dom has no canvas, so Phaser is replaced by tiny drawing stubs. This
// exercises the scene's create/render code paths for every board view without
// booting Phaser.
vi.mock("phaser", () => {
  class Stub {
    setDepth(): this {
      return this;
    }
    setOrigin(): this {
      return this;
    }
    setAlpha(): this {
      return this;
    }
    setScale(): this {
      return this;
    }
    setPosition(): this {
      return this;
    }
    setSize(): this {
      return this;
    }
    setText(): this {
      return this;
    }
    fillStyle(): this {
      return this;
    }
    fillRect(): this {
      return this;
    }
    setFillStyle(): this {
      return this;
    }
    setStrokeStyle(): this {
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
    destroy(): void {}
    clear(): void {}
  }

  class Scene {
    add = {
      graphics: () => new Stub(),
      container: () => new Stub(),
      text: () => new Stub(),
      rectangle: () => new Stub(),
      circle: () => new Stub(),
      tileSprite: () => new Stub(),
    };
    tweens = { add: () => ({ stop: () => undefined }) };
    scale = { width: 900, height: 640, on: () => undefined, off: () => undefined };
    textures = { exists: () => false, createCanvas: () => null };
    keyboardHandlers = new Map<string, () => void>();
    input = {
      keyboard: {
        on: (event: string, handler: () => void) => {
          this.keyboardHandlers.set(event, handler);
        },
        removeAllListeners: () => this.keyboardHandlers.clear(),
        fireKey: (event: string) => this.keyboardHandlers.get(event)?.(),
      },
      on: () => undefined,
      off: () => undefined,
      mouse: { disableContextMenu: () => undefined },
      hitTestPointer: () => [],
    };
    cameras = { main: { setBackgroundColor: () => undefined } };
    events = { once: () => undefined };
    scene = { pause: () => undefined, resume: () => undefined };
    time = { now: 0 };

    constructor(_key?: string) {}
  }

  return { default: { Scene, Scenes: { Events: { SHUTDOWN: "shutdown" } } } };
});

import { GameShell } from "../../shell/GameShell";
import { onePageQuestGame } from "./index";
import type { OnePageQuestScene } from "./scene";
import type { QuestSession } from "./session";

interface SceneInternals {
  session: QuestSession;
  render: () => void;
}

describe("one-page-quest scene", () => {
  it("renders setup, fight, merchant and end views without a canvas", () => {
    localStorage.clear();
    const shell = new GameShell({
      title: onePageQuestGame.meta.name,
      chips: onePageQuestGame.meta.hud?.map((chip) => ({
        key: chip.key,
        label: chip.label,
        value: chip.initial,
      })),
      pad: onePageQuestGame.meta.pad ?? null,
    });
    const game = onePageQuestGame.create({ shell });
    const scene = game.scenes[0] as OnePageQuestScene | undefined;
    expect(scene).toBeDefined();
    if (!scene) return;
    const internals = scene as unknown as SceneInternals;

    scene.create();
    scene.update(0, 16);

    // Hero select -> a run.
    internals.session.start("hunter");
    internals.render();
    expect(internals.session.run?.heroId).toBe("hunter");

    // Fight view plus a hint.
    scene.hint();
    scene.update(16, 16);

    // Merchant view for every tab.
    internals.session.cheat("win");
    internals.render();
    expect(internals.session.run?.phase).toBe("shop");
    for (const tab of ["apothecary", "trader", "scribe"] as const) {
      internals.session.setShopTab(tab);
      internals.render();
    }

    // Back to a fight, then a boss defeat ends the run and opens the result dialog.
    internals.session.nextFight();
    internals.render();
    const state = internals.session.run;
    if (state) {
      state.levelNum = 100;
      state.dice = [1, 1, 1, 1, 1].map((v) => ({ v }));
      state.chosen = [0, 1, 2, 3, 4];
    }
    internals.session.attack();
    expect(shell.isDialogOpen("result")).toBe(true);
    shell.hideDialog("result");
    expect(internals.session.run?.phase).toBe("end");

    // Dialogs, pause and restart.
    game.help?.();
    shell.hideDialog("help");
    game.cheats?.();
    shell.hideDialog("cheats");
    game.pause?.(true);
    game.pause?.(false);
    game.restart?.();
    scene.update(32, 16);

    // Adaptive layouts: compact portrait and short landscape re-render every
    // view without a canvas (the stub scale is mutable).
    const stage = (scene as unknown as { scale: { width: number; height: number } }).scale;
    stage.width = 360;
    stage.height = 640;
    internals.render();
    internals.session.start("scholar");
    internals.render();
    internals.session.cheat("win");
    internals.render();
    internals.session.setShopTab("apothecary");
    internals.render();
    internals.session.nextFight();
    stage.width = 640;
    stage.height = 360;
    internals.render();
    internals.session.cheat("win");
    internals.render();
    stage.width = 900;
    stage.height = 640;
    internals.render();

    game.destroy();
    shell.destroy();
  });
});
