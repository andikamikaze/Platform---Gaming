// @vitest-environment happy-dom
import { describe, expect, it, vi } from "vitest";

// happy-dom has no canvas, so Phaser is replaced by tiny drawing stubs. This
// exercises the scene's create/layout/render/input/mode code paths.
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
    setPosition(): this {
      return this;
    }
    setText(): this {
      return this;
    }
    setColor(): this {
      return this;
    }
    setVisible(): this {
      return this;
    }
  }

  class Rectangle {
    input = null;
    readonly handlers = new Map<string, (...args: unknown[]) => void>();
    setOrigin(): this {
      return this;
    }
    setDepth(): this {
      return this;
    }
    setInteractive(): this {
      return this;
    }
    on(event: string, handler: (...args: unknown[]) => void): this {
      this.handlers.set(event, handler);
      return this;
    }
    setPosition(): this {
      return this;
    }
    setDisplaySize(): this {
      return this;
    }
    fire(event: string, ...args: unknown[]): void {
      this.handlers.get(event)?.(...args);
    }
  }

  class Scene {
    add = {
      graphics: () => new Graphics(),
      tileSprite: () => new TileSprite(),
      text: () => new Text(),
      rectangle: () => new Rectangle(),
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
      addPointer: () => undefined,
      keyboard: { on: () => undefined, off: () => undefined },
    };
    cameras = { main: { setBackgroundColor: () => undefined } };
    events = { once: () => undefined };
    scene = { pause: () => undefined, resume: () => undefined, isActive: () => true };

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
import { virtualPianoGame } from "./index";
import type { VirtualPianoScene } from "./scene";

interface HitRect {
  fire(event: string, ...args: unknown[]): void;
}

interface KeyView {
  rect: HitRect;
}

function makeShell(): GameShell {
  return new GameShell({
    title: virtualPianoGame.meta.name,
    chips: virtualPianoGame.meta.hud?.map((chip) => ({
      key: chip.key,
      label: chip.label,
      value: chip.initial,
    })),
    pad: virtualPianoGame.meta.pad ?? null,
  });
}

describe("virtual-piano scene", () => {
  it("creates, renders, plays keys and cycles modes without a canvas", () => {
    expect(virtualPianoGame.meta.pixelArt).toBe(true);
    const shell = makeShell();
    const game = virtualPianoGame.create({ shell });
    const scene = game.scenes[0] as VirtualPianoScene | undefined;
    expect(scene).toBeDefined();
    if (!scene) return;

    scene.create();
    scene.update(0, 16);

    // Pointer press on a key: challenge repeat path, then release.
    const keys = (scene as unknown as { keys: KeyView[] }).keys;
    const pointer = { id: 0 };
    keys[0]?.rect.fire("pointerdown", pointer);
    scene.update(0, 16);
    keys[0]?.rect.fire("pointerup", pointer);

    // Free mode draws trails from the same key handlers.
    scene.setMode("free");
    scene.update(0, 16);
    keys[4]?.rect.fire("pointerdown", pointer);
    scene.update(0, 100);
    keys[4]?.rect.fire("pointerup", pointer);

    // Listen and Learn draw the falling-note lane.
    scene.setMode("listen");
    scene.update(0, 500);
    scene.setMode("learn");
    scene.update(0, 500);

    scene.cycleLabels();
    scene.cycleLabels();
    scene.toggleCheat("labels");
    scene.hint();

    scene.setMode("challenge");
    scene.restartLevel();
    scene.newGame();
    scene.setPaused(true);
    scene.setPaused(false);
    scene.update(0, 16);

    game.destroy();
    shell.destroy();
  });
});
