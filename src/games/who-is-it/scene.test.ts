// @vitest-environment happy-dom
import { describe, expect, it, vi } from "vitest";

// happy-dom has no canvas, so Phaser is replaced by tiny drawing stubs. This
// exercises the scene's create/layout/render/input/dialog code paths.
vi.mock("phaser", () => {
  class Graphics {
    setDepth(): this {
      return this;
    }
    setScale(): this {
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

  class Text {
    width = 20;
    height = 12;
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
    setColor(): this {
      return this;
    }
    setFontSize(): this {
      return this;
    }
    setAlpha(): this {
      return this;
    }
    setShadow(): this {
      return this;
    }
    setWordWrapWidth(): this {
      return this;
    }
    setMaxLines(): this {
      return this;
    }
  }

  class Image {
    setTexture(): this {
      return this;
    }
    setDisplaySize(): this {
      return this;
    }
    setPosition(): this {
      return this;
    }
    setVisible(): this {
      return this;
    }
  }

  class Zone {
    setInteractive(): this {
      return this;
    }
    on(): this {
      return this;
    }
    setOrigin(): this {
      return this;
    }
    setSize(): this {
      return this;
    }
  }

  class Container {
    list: unknown[] = [];
    constructor(_x?: number, _y?: number, children?: unknown[]) {
      if (children) this.add(children);
    }
    add(child: unknown): this {
      if (Array.isArray(child)) this.list.push(...child);
      else this.list.push(child);
      return this;
    }
    destroy(): void {
      this.list.length = 0;
    }
    removeAll(): void {
      this.list.length = 0;
    }
    setPosition(): this {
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

  class Scene {
    add = {
      graphics: () => new Graphics(),
      text: () => new Text(),
      image: () => new Image(),
      zone: () => new Zone(),
      container: (_x?: number, _y?: number, children?: unknown[]) => new Container(_x, _y, children),
      tileSprite: () => new TileSprite(),
    };
    tweens = {
      add: (config: { onComplete?: () => void }) => {
        config.onComplete?.();
        return { stop: () => undefined };
      },
      killAll: () => undefined,
    };
    time = { now: 0, delayedCall: () => ({ remove: () => undefined }) };
    scale = { width: 900, height: 640, on: () => undefined, off: () => undefined };
    input = {
      keyboard: { on: () => undefined, off: () => undefined, removeAllListeners: () => undefined },
    };
    cameras = { main: { setBackgroundColor: () => undefined } };
    events = { once: () => undefined };
    scene = { pause: () => undefined, resume: () => undefined };
    textures = {
      exists: () => false,
      createCanvas: () => null,
      on: () => undefined,
      off: () => undefined,
    };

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
import { whoIsItGame } from "./index";
import type { WhoIsItScene } from "./scene";

describe("who-is-it scene", () => {
  it("builds the setup and game windows, then survives cheats and restarts", () => {
    expect(whoIsItGame.meta.pixelArt).toBe(true);
    const shell = new GameShell({
      title: whoIsItGame.meta.name,
      chips: whoIsItGame.meta.hud?.map((chip) => ({
        key: chip.key,
        label: chip.label,
        value: chip.initial,
      })),
      pad: whoIsItGame.meta.pad ?? null,
    });
    const game = whoIsItGame.create({ shell });
    const scene = game.scenes[0] as WhoIsItScene | undefined;
    expect(scene).toBeDefined();
    if (!scene) return;

    scene.create();
    scene.update(0, 16);

    // Keyboard flow: Enter starts a campaign, the rest exercises board input.
    const key = (code: string): void =>
      (
        scene as unknown as {
          handleKey(event: { code: string; preventDefault(): void }): void;
        }
      ).handleKey({ code, preventDefault: () => undefined });
    key("Enter");
    scene.update(0, 16);
    key("ArrowRight");
    key("ArrowUp");
    key("KeyG");
    key("KeyA");
    key("Space");
    key("KeyQ");
    key("KeyE");

    scene.toggleRevealCheat();
    scene.toggleAutoFlipCheat();
    scene.skipTurnCheat();
    scene.awardScoreCheat();
    scene.restartLevel();
    scene.nextLevel();
    scene.setPaused(true);
    scene.setPaused(false);
    scene.update(0, 16);

    game.destroy();
    shell.destroy();
  });
});
