// @vitest-environment happy-dom
import { describe, expect, it, vi } from "vitest";

// happy-dom has no canvas, so Phaser is replaced by tiny drawing stubs. This
// exercises the scene's create/render/input/dialog code paths.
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

  class Container {
    private readonly children: unknown[] = [];
    add(child: unknown | unknown[]): this {
      if (Array.isArray(child)) this.children.push(...child);
      else this.children.push(child);
      return this;
    }
    getAll(): unknown[] {
      return this.children.slice();
    }
    removeAll(): this {
      this.children.length = 0;
      return this;
    }
  }

  class Text {
    x = 0;
    y = 0;
    width = 0;
    height = 0;
    setOrigin(): this {
      return this;
    }
    setPosition(x: number, y: number): this {
      this.x = x;
      this.y = y;
      return this;
    }
    setY(y: number): this {
      this.y = y;
      return this;
    }
    setScale(): this {
      return this;
    }
    setWordWrapWidth(): this {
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

  class TileSprite {
    setOrigin(): this {
      return this;
    }
    setSize(): this {
      return this;
    }
  }

  class Scene {
    add = {
      graphics: () => new Graphics(),
      container: () => new Container(),
      text: () => new Text(),
      rectangle: () => new Rectangle(),
      tileSprite: () => new TileSprite(),
    };
    textures = {
      exists: () => false,
      createCanvas: () => ({
        context: { fillStyle: "", fillRect: () => undefined },
        refresh: () => undefined,
      }),
    };
    scale = { width: 900, height: 640, on: () => undefined, off: () => undefined };
    input = {
      mouse: { disableContextMenu: () => undefined },
      on: () => undefined,
      off: () => undefined,
      keyboard: { on: () => undefined, off: () => undefined },
    };
    cameras = { main: { setBackgroundColor: () => undefined } };
    events = { once: () => undefined };
    tweens = { add: () => ({ stop: () => undefined }), killTweensOf: () => undefined };
    scene = { pause: () => undefined, resume: () => undefined };

    constructor(_key?: string) {}
  }

  return {
    default: {
      Scene,
      Scenes: { Events: { SHUTDOWN: "shutdown" } },
      Math: { Clamp: (value: number, min: number, max: number) => Math.max(min, Math.min(max, value)) },
    },
  };
});

import { GameShell } from "../../shell/GameShell";
import { charadesGame } from "./index";
import type { CharadesScene } from "./scene";

describe("charades scene", () => {
  it("creates, renders, starts a party round and restarts without a canvas", () => {
    expect(charadesGame.meta.pixelArt).toBe(true);
    const shell = new GameShell({
      title: charadesGame.meta.name,
      chips: charadesGame.meta.hud?.map((chip) => ({
        key: chip.key,
        label: chip.label,
        value: chip.initial,
      })),
      pad: charadesGame.meta.pad ?? null,
    });
    const game = charadesGame.create({ shell });
    const scene = game.scenes[0] as CharadesScene | undefined;
    expect(scene).toBeDefined();
    if (!scene) return;

    scene.create();
    scene.update(0, 16);
    expect(scene.currentRound()).not.toBeNull();

    scene.useHint();
    scene.applyCheat("time");
    scene.pass();
    scene.restartLevel();
    scene.update(0, 16);

    scene.startParty(30);
    scene.update(0, 16);
    scene.partyNext(true);
    scene.partyNext(false);
    scene.backToCampaign();

    scene.setPaused(true);
    scene.setPaused(false);
    scene.update(0, 16);
    scene.nextLevel();

    game.destroy();
    shell.destroy();
  });
});
