// @vitest-environment happy-dom
import { describe, expect, it, vi } from "vitest";

// happy-dom has no canvas, so Phaser is replaced by tiny drawing stubs. This
// exercises layout/render/input code paths without a renderer.
const state = vi.hoisted(() => ({
  keyHandlers: new Map<string, (event?: unknown) => void>(),
  zoneHandlers: [] as Array<(pointer?: unknown) => void>,
  wheelHandlers: [] as Array<(pointer?: unknown, over?: unknown, dx?: number, dy?: number) => void>,
  shutdown: null as null | (() => void),
  pauses: 0,
}));

vi.mock("phaser", () => {
  class Stub {
    add(): this {
      return this;
    }
    beginPath(): this {
      return this;
    }
    destroy(): void {}
    fillCircle(): this {
      return this;
    }
    fillRect(): this {
      return this;
    }
    fillRoundedRect(): this {
      return this;
    }
    fillStyle(): this {
      return this;
    }
    fillTriangle(): this {
      return this;
    }
    lineBetween(): this {
      return this;
    }
    lineStyle(): this {
      return this;
    }
    lineTo(): this {
      return this;
    }
    moveTo(): this {
      return this;
    }
    on(event: string, handler: (pointer?: unknown) => void): this {
      if (event === "pointerdown") state.zoneHandlers.push(handler);
      return this;
    }
    removeAll(): this {
      return this;
    }
    setInteractive(): this {
      return this;
    }
    setOrigin(): this {
      return this;
    }
    strokePath(): this {
      return this;
    }
    strokeRect(): this {
      return this;
    }
    strokeRoundedRect(): this {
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
    setTexture(): this {
      return this;
    }
  }

  class Scene {
    private readonly made = new Set<string>();
    add = {
      container: () => new Stub(),
      graphics: () => new Stub(),
      text: () => new Stub(),
      tileSprite: () => new TileSprite(),
      zone: () => new Stub(),
    };
    textures = {
      exists: (key: string) => this.made.has(key),
      createCanvas: (key: string) => {
        this.made.add(key);
        return {
          context: { fillStyle: "", fillRect: () => undefined },
          refresh: () => undefined,
        };
      },
    };
    scale = { width: 960, height: 600, on: () => undefined, off: () => undefined };
    input = {
      keyboard: {
        on: (event: string, handler: (event?: unknown) => void) => {
          state.keyHandlers.set(event, handler);
        },
        addCapture: () => undefined,
        removeAllListeners: () => undefined,
      },
      mouse: { disableContextMenu: () => undefined },
      on: (event: string, handler: (...args: unknown[]) => void) => {
        if (event === "wheel") {
          state.wheelHandlers.push(handler as (pointer?: unknown, over?: unknown, dx?: number, dy?: number) => void);
        }
      },
      off: () => undefined,
    };
    cameras = { main: { setBackgroundColor: () => undefined } };
    events = {
      once: (_event: string, callback: () => void) => {
        state.shutdown = callback;
      },
    };
    time = { delayedCall: () => ({ remove: () => undefined }) };
    scene = {
      pause: () => {
        state.pauses += 1;
      },
      resume: () => {
        state.pauses -= 1;
      },
    };
  }

  return { default: { Scene, Scenes: { Events: { SHUTDOWN: "shutdown" } } } };
});

import { GameShell } from "../../shell/GameShell";
import { miniCityBuilderGame } from "./index";
import type { MiniCityBuilderScene } from "./scene";
import type { MiniCitySession } from "./session";

function mount(): { shell: GameShell; scene: MiniCityBuilderScene } {
  const shell = new GameShell({
    title: miniCityBuilderGame.meta.name,
    chips: miniCityBuilderGame.meta.hud?.map((chip) => ({
      key: chip.key,
      label: chip.label,
      value: chip.initial,
    })),
    pad: miniCityBuilderGame.meta.pad ?? null,
  });
  const game = miniCityBuilderGame.create({ shell });
  const scene = game.scenes[0] as MiniCityBuilderScene;
  scene.create();
  return { shell, scene };
}

function sessionOf(scene: MiniCityBuilderScene): MiniCitySession {
  return (scene as unknown as { session: MiniCitySession }).session;
}

describe("city-builder scene", () => {
  it("mounts, renders and reacts to keyboard, pointer and wheel input", () => {
    const { shell, scene } = mount();
    scene.update();

    for (const event of [
      "keydown-RIGHT",
      "keydown-W",
      "keydown-ENTER",
      "keydown-SPACE",
      "keydown-X",
      "keydown-ONE",
      "keydown-Q",
      "keydown-E",
      "keydown-V",
      "keydown-I",
      "keydown-R",
    ]) {
      state.keyHandlers.get(event)?.({ preventDefault: () => undefined });
    }

    const board = state.zoneHandlers[0];
    const pointer = (right: boolean) => ({
      worldX: 8 + 46 * 4 + 1,
      worldY: 93 + 46 * 4 + 1,
      rightButtonDown: () => right,
    });
    board?.(pointer(false));
    board?.(pointer(true));

    state.wheelHandlers[0]?.({ worldX: 8 + 46 * 4 + 1, worldY: 93 + 46 * 4 + 1 }, {}, 0, 1);
    state.wheelHandlers[0]?.({ worldX: 8 + 46 * 4 + 1, worldY: 93 + 46 * 4 + 1 }, {}, 0, -1);
    state.wheelHandlers[0]?.({ worldX: 0, worldY: 0 }, {}, 0, 1);

    scene.setPaused(true);
    expect(state.pauses).toBe(1);
    scene.setPaused(false);
    expect(state.pauses).toBe(0);

    scene.showHint();
    scene.restartLevel();
    expect(sessionOf(scene).levelIndex).toBeGreaterThanOrEqual(1);

    state.shutdown?.();
    shell.destroy();
  });

  it("renders the compact layout and finishes a level through the win cheat", () => {
    const { shell, scene } = mount();
    const scale = (scene as unknown as { scale: { width: number; height: number } }).scale;
    scale.width = 420;
    scale.height = 700;
    scene.restartLevel();

    scene.cheat("win");
    expect(shell.isDialogOpen("result")).toBe(true);
    const session = sessionOf(scene);
    expect(session.match.phase).toBe("over");
    expect(session.match.result?.won).toBe(true);

    scene.nextLevel();
    expect(shell.isDialogOpen("result")).toBe(false);
    expect(sessionOf(scene).levelIndex).toBeGreaterThanOrEqual(2);
    shell.destroy();
  });

  it("applies the remaining cheats without spending a round", () => {
    const { shell, scene } = mount();
    const session = sessionOf(scene);
    const round = session.match.round;
    const money = session.match.city.money;
    scene.cheat("money");
    expect(session.match.city.money).toBe(money + 500);
    scene.cheat("happy");
    expect(session.match.city.cheatHappy).toBe(true);
    scene.cheat("free");
    expect(session.match.city.cheatFree).toBe(true);
    scene.cheat("upkeep");
    expect(session.match.city.cheatUpkeep).toBe(true);
    scene.cheat("fill");
    expect(session.match.city.pop).toBeGreaterThan(0);
    expect(session.match.round).toBe(round);
    expect(session.cheated).toBe(true);
    shell.destroy();
  });
});
