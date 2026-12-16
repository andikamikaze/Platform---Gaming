// @vitest-environment happy-dom
import { describe, expect, it, vi } from "vitest";

// happy-dom has no canvas, so Phaser is replaced by tiny drawing stubs. This
// exercises the scene's create/layout/render/hint code paths without a GPU.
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
    setVisible(): this {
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
    destroy(): void {
      this.children.length = 0;
    }
    setPosition(): this {
      return this;
    }
    setScale(): this {
      return this;
    }
    setAngle(): this {
      return this;
    }
  }

  class Text {
    width = 24;
    height = 12;
    setOrigin(): this {
      return this;
    }
    setPosition(): this {
      return this;
    }
    setY(): this {
      return this;
    }
    setText(): this {
      return this;
    }
    setFontSize(): this {
      return this;
    }
    setColor(): this {
      return this;
    }
    setVisible(): this {
      return this;
    }
  }

  class Image {
    setDisplaySize(): this {
      return this;
    }
    setPosition(): this {
      return this;
    }
    setVisible(): this {
      return this;
    }
    setTint(): this {
      return this;
    }
    setTexture(): this {
      return this;
    }
  }

  class Rectangle {
    setInteractive(): this {
      return this;
    }
    disableInteractive(): this {
      return this;
    }
    setPosition(): this {
      return this;
    }
    setSize(): this {
      return this;
    }
    on(): this {
      return this;
    }
  }

  class Scene {
    add = {
      graphics: () => new Graphics(),
      tileSprite: () => new TileSprite(),
      container: () => new Container(),
      text: () => new Text(),
      image: () => new Image(),
      rectangle: () => new Rectangle(),
    };
    textures = {
      exists: () => false,
      createCanvas: () => ({
        context: { fillStyle: "", fillRect: () => undefined },
        refresh: () => undefined,
      }),
      addBase64: () => undefined,
      on: () => undefined,
      off: () => undefined,
    };
    tweens = { add: () => ({ stop: () => undefined }), killTweensOf: () => undefined };
    time = { delayedCall: () => ({ remove: () => undefined }) };
    scale = { width: 900, height: 640, on: () => undefined, off: () => undefined };
    input = { keyboard: { on: () => undefined, off: () => undefined } };
    cameras = { main: { setBackgroundColor: () => undefined } };
    events = { once: () => undefined };
    scene = { pause: () => undefined, resume: () => undefined };

    constructor(_key?: string) {}
  }

  return {
    default: {
      Scene,
      Scenes: { Events: { SHUTDOWN: "shutdown" } },
      Textures: { Events: { ADD: "add" } },
    },
  };
});

import { GameShell } from "../../shell/GameShell";
import { alphabetMatchGame } from "./index";
import type { AlphabetMatchScene } from "./scene";

describe("alphabet-match scene", () => {
  it("creates, renders, hints and restarts without a canvas", () => {
    expect(alphabetMatchGame.meta.pixelArt).toBe(true);
    const shell = new GameShell({
      title: alphabetMatchGame.meta.name,
      chips: alphabetMatchGame.meta.hud?.map((chip) => ({
        key: chip.key,
        label: chip.label,
        value: chip.initial,
      })),
      pad: alphabetMatchGame.meta.pad ?? null,
    });
    const game = alphabetMatchGame.create({ shell });
    const scene = game.scenes[0] as AlphabetMatchScene | undefined;
    expect(scene).toBeDefined();
    if (!scene) return;

    scene.create();
    scene.update();

    // The first visit opens the guide; restarting closes it and rebuilds.
    scene.restartLevel();
    scene.hint();
    expect(scene.isRevealOn()).toBe(false);
    expect(scene.toggleReveal()).toBe(true);
    expect(scene.toggleReveal()).toBe(false);

    scene.cheatPair();
    scene.cheatClear();
    scene.setPaused(true);
    scene.setPaused(false);
    scene.update();

    game.destroy();
    shell.destroy();
  });
});
