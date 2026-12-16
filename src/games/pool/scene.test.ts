// @vitest-environment happy-dom
import { describe, expect, it, vi } from "vitest";

// happy-dom has no canvas, so Phaser is replaced by tiny drawing stubs. This
// exercises layout, render and input code paths without a renderer.
const state = vi.hoisted(() => ({
  keyHandlers: new Map<string, (event?: unknown) => void>(),
  resize: null as null | (() => void),
  timers: [] as Array<() => void>,
}));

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
    add(): this {
      return this;
    }
    setDepth(): this {
      return this;
    }
    setPosition(): this {
      return this;
    }
    setScale(): this {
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

  class TileSprite {
    setOrigin(): this {
      return this;
    }
    setDepth(): this {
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
      tileSprite: () => new TileSprite(),
    };
    textures = { exists: () => false, createCanvas: () => null };
    scale = {
      width: 900,
      height: 640,
      on: (_event: string, handler: () => void, context?: unknown) => {
        state.resize = context ? handler.bind(context) : handler;
      },
      off: () => undefined,
    };
    input = {
      on: () => undefined,
      off: () => undefined,
      mouse: { disableContextMenu: () => undefined },
      keyboard: {
        on: (event: string, handler: (native?: unknown) => void, context?: unknown) => {
          state.keyHandlers.set(event, context ? handler.bind(context) : handler);
        },
        off: () => undefined,
      },
    };
    cameras = { main: { setBackgroundColor: () => undefined } };
    events = { once: () => undefined };
    time = {
      delayedCall: (_ms: number, fn: () => void) => {
        state.timers.push(fn);
        return { remove: () => undefined };
      },
    };
    scene = { pause: () => undefined, resume: () => undefined };
    constructor(_key?: string) {}
  }

  return { default: { Scene, Scenes: { Events: { SHUTDOWN: "shutdown" } } } };
});

import { GameShell } from "../../shell/GameShell";
import { poolGame } from "./index";
import type { PoolScene } from "./scene";

function mount(): { shell: GameShell; scene: PoolScene } {
  const shell = new GameShell({
    title: poolGame.meta.name,
    chips: poolGame.meta.hud?.map((chip) => ({ key: chip.key, label: chip.label, value: chip.initial })),
    pad: poolGame.meta.pad ?? null,
  });
  const game = poolGame.create({ shell });
  const scene = game.scenes[0] as PoolScene;
  scene.create();
  return { shell, scene };
}

function press(code: string): void {
  state.keyHandlers.get("keydown")?.({
    code,
    target: null,
    ctrlKey: false,
    metaKey: false,
    altKey: false,
    shiftKey: false,
    preventDefault: () => undefined,
  });
}

describe("pool scene rendering", () => {
  it("mounts, aims, shoots and restarts without a canvas", () => {
    const { shell, scene } = mount();
    expect(poolGame.meta.pixelArt).toBe(true);
    scene.update(0, 16);

    expect(scene.autoAim()).toBe(true);
    scene.update(0, 16);
    press("Space");
    scene.update(0, 16);
    scene.update(0, 16);

    scene.restartLevel();
    scene.cheatPot();
    scene.resetFouls();
    scene.update(0, 16);

    scene.setPaused(true);
    scene.setPaused(false);
    scene.update(0, 16);

    const scale = (scene as unknown as { scale: { width: number; height: number } }).scale;
    scale.width = 420;
    scale.height = 700;
    state.resize?.();
    scene.update(0, 16);

    shell.destroy();
  });
});
