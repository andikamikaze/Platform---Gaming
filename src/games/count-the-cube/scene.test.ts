// @vitest-environment happy-dom
import { describe, expect, it, vi } from "vitest";

// happy-dom has no canvas, so Phaser is replaced by tiny drawing stubs. This
// exercises the scene's create/render/keypad/cheat code paths without a GPU.
const state = vi.hoisted(() => ({
  zoneHandlers: [] as Array<() => void>,
}));

vi.mock("phaser", () => {
  class Graphics {
    fillStyle(): this {
      return this;
    }
    fillRect(): this {
      return this;
    }
    clear(): this {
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
    private readonly children: unknown[] = [];
    add(child: unknown | unknown[]): this {
      if (Array.isArray(child)) this.children.push(...child);
      else this.children.push(child);
      return this;
    }
    removeAll(): this {
      this.children.length = 0;
      return this;
    }
  }

  class Text {
    setOrigin(): this {
      return this;
    }
    setWordWrapWidth(): this {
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
    on(_event: string, handler: () => void): this {
      state.zoneHandlers.push(handler);
      return this;
    }
  }

  class Scene {
    add = {
      graphics: () => new Graphics(),
      tileSprite: () => new TileSprite(),
      container: () => new Container(),
      text: () => new Text(),
      zone: () => new Zone(),
    };
    textures = {
      exists: () => false,
      createCanvas: () => ({
        context: { fillStyle: "", fillRect: () => undefined },
        refresh: () => undefined,
      }),
    };
    time = { now: 0 };
    scale = { width: 900, height: 640, on: () => undefined, off: () => undefined };
    input = {
      on: () => undefined,
      off: () => undefined,
      keyboard: { on: () => undefined, off: () => undefined },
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
import { countTheCubeGame } from "./index";
import type { CountCubeScene } from "./scene";

describe("count-the-cube scene", () => {
  it("creates, renders, presses keys and restarts without a canvas", () => {
    expect(countTheCubeGame.meta.pixelArt).toBe(true);
    const shell = new GameShell({
      title: countTheCubeGame.meta.name,
      chips: countTheCubeGame.meta.hud?.map((chip) => ({
        key: chip.key,
        label: chip.label,
        value: chip.initial,
      })),
      pad: countTheCubeGame.meta.pad ?? null,
    });
    const game = countTheCubeGame.create({ shell });
    const scene = game.scenes[0] as CountCubeScene | undefined;
    expect(scene).toBeDefined();
    if (!scene) return;

    scene.create();
    scene.update();
    expect(state.zoneHandlers.length).toBeGreaterThanOrEqual(12);

    // Type a digit on the keypad, then auto-fill and submit with OK.
    state.zoneHandlers[0]?.();
    scene.autofillAnswer();
    state.zoneHandlers[state.zoneHandlers.length - 1]?.();
    // The verify view now offers the advance button.
    state.zoneHandlers[state.zoneHandlers.length - 1]?.();

    scene.toggleRevealCheat();
    expect(scene.revealOn).toBe(true);
    scene.toggleXrayCheat();
    expect(scene.xrayOn).toBe(true);
    scene.toggleRevealCheat();
    scene.toggleXrayCheat();
    scene.restartLevel();
    scene.setPaused(true);
    scene.setPaused(false);
    scene.update();

    game.destroy();
    shell.destroy();
  });
});
