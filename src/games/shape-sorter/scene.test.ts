// @vitest-environment happy-dom
import { describe, expect, it, vi } from "vitest";

// happy-dom has no canvas, so Phaser is replaced by tiny drawing stubs. This
// exercises the scene's create/layout/render/answer/cheat code paths.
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
    x: number;
    y: number;
    private readonly children: unknown[] = [];

    constructor(x = 0, y = 0) {
      this.x = x;
      this.y = y;
    }
    add(child: unknown | unknown[]): this {
      if (Array.isArray(child)) this.children.push(...child);
      else this.children.push(child);
      return this;
    }
    removeAll(): this {
      this.children.length = 0;
      return this;
    }
    setPosition(x: number, y: number): this {
      this.x = x;
      this.y = y;
      return this;
    }
    destroy(): void {}
  }

  class Text {
    width = 96;
    setOrigin(): this {
      return this;
    }
    setAlpha(): this {
      return this;
    }
    setText(): this {
      return this;
    }
    setPosition(): this {
      return this;
    }
    setFontSize(): this {
      return this;
    }
    setWordWrapWidth(): this {
      return this;
    }
    setColor(): this {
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
    setPosition(): this {
      return this;
    }
  }

  class Scene {
    add = {
      graphics: () => new Graphics(),
      tileSprite: () => new TileSprite(),
      container: (x?: number, y?: number) => new Container(x, y),
      text: () => new Text(),
      rectangle: () => new Rectangle(),
    };
    textures = { exists: () => true };
    tweens = { add: () => ({ stop: () => undefined }), killTweensOf: () => undefined };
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
import { shapeSorterGame } from "./index";
import type { ShapeSorterScene } from "./scene";
import type { ShapeSorterSession } from "./session";

function makeShell(): GameShell {
  return new GameShell({
    title: shapeSorterGame.meta.name,
    chips: shapeSorterGame.meta.hud?.map((chip) => ({
      key: chip.key,
      label: chip.label,
      value: chip.initial,
    })),
    pad: shapeSorterGame.meta.pad ?? null,
  });
}

describe("shape-sorter scene", () => {
  it("creates, renders, auto-plays turns and restarts without a canvas", () => {
    expect(shapeSorterGame.meta.pixelArt).toBe(true);
    const shell = makeShell();
    const game = shapeSorterGame.create({ shell });
    const scene = game.scenes[0] as ShapeSorterScene | undefined;
    expect(scene).toBeDefined();
    if (!scene) return;

    scene.create();
    scene.update(0, 16);

    scene.toggleCheat("auto");
    expect(scene.isCheatOn("auto")).toBe(true);
    for (let step = 0; step < 8; step += 1) scene.update(0, 1000);

    const session = (scene as unknown as { session: ShapeSorterSession }).session;
    expect(session.match.scores[0]).toBeGreaterThan(0);

    scene.toggleCheat("reveal");
    expect(scene.isCheatOn("reveal")).toBe(true);
    scene.toggleCheat("reveal");
    scene.addHeartCheat();
    scene.skipCheat();
    scene.clearCheats();
    expect(scene.isCheatOn("auto")).toBe(false);

    scene.restartMatch();
    expect(session.match.scores).toEqual([0, 0]);
    scene.nextLevel();
    scene.setPaused(true);
    scene.setPaused(false);
    scene.update(0, 16);

    game.destroy();
    shell.destroy();
  });
});
