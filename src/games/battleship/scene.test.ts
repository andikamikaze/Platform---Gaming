// @vitest-environment happy-dom
import { describe, expect, it, vi } from "vitest";

// happy-dom has no canvas, so Phaser is replaced by tiny drawing stubs. This
// exercises the battleship scene's create/rebuild/input/cheat/restart paths.
vi.mock("phaser", () => {
  class Stub {
    input: { hitArea: unknown } | null = null;
    children: Stub[] = [];
    visible = true;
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
    setAlpha(): this {
      return this;
    }
    setVisible(visible = true): this {
      this.visible = visible;
      return this;
    }
    setColor(): this {
      return this;
    }
    setText(): this {
      return this;
    }
    setWordWrapWidth(): this {
      return this;
    }
    setInteractive(): this {
      return this;
    }
    on(): this {
      return this;
    }
    add(child: Stub): this {
      this.children.push(child);
      return this;
    }
    removeAll(): this {
      this.children = [];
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
      text: () => new Stub(),
      container: () => new Stub(),
      tileSprite: () => new Stub(),
      zone: () => new Stub(),
    };
    textures = {
      exists: () => true,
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
      keyboard: {
        on: () => undefined,
        off: () => undefined,
        removeAllListeners: () => undefined,
      },
    };
    cameras = { main: { setBackgroundColor: () => undefined } };
    events = { once: () => undefined };
    tweens = { add: () => ({ stop: () => undefined }), killAll: () => undefined };
    time = { delayedCall: () => ({ remove: () => undefined }) };
    scene = { pause: () => undefined, resume: () => undefined };

    constructor(_key?: string) {}
  }

  return {
    default: {
      Scene,
      Scenes: { Events: { SHUTDOWN: "shutdown" } },
      Geom: { Rectangle: class {} },
    },
  };
});

import { GameShell } from "../../shell/GameShell";
import { battleshipGame } from "./index";
import type { BattleshipScene } from "./scene";

describe("battleship scene", () => {
  it("renders both grids, toggles cheats and restarts without a canvas", () => {
    expect(battleshipGame.meta.pixelArt).toBe(true);
    const shell = new GameShell({
      title: battleshipGame.meta.name,
      chips: battleshipGame.meta.hud?.map((chip) => ({
        key: chip.key,
        label: chip.label,
        value: chip.initial,
      })),
      pad: battleshipGame.meta.pad ?? null,
    });
    const game = battleshipGame.create({ shell });
    const scene = game.scenes[0] as BattleshipScene | undefined;
    expect(scene).toBeDefined();
    if (!scene) return;

    scene.create();
    scene.update();
    expect(scene.session.state.players).toHaveLength(2);

    scene.addCashCheat();
    scene.toggleRevealCheat();
    scene.toggleMinesCheat();
    scene.toggleFreezeCheat();
    scene.hintCheat();
    scene.restartLevel();
    scene.nextLevel();
    scene.setPaused(true);
    scene.setPaused(false);
    scene.update();

    game.destroy();
    shell.destroy();
  });
});
