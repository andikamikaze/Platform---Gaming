// @vitest-environment happy-dom
import { describe, expect, it, vi } from "vitest";

// happy-dom has no canvas, so Phaser is replaced by tiny drawing stubs. This
// exercises layout/render/input code paths without a renderer.
const state = vi.hoisted(() => ({
  keyHandlers: new Map<string, (event?: unknown) => void>(),
  zoneHandlers: [] as Array<(pointer?: unknown) => void>,
}));

vi.mock("phaser", () => {
  class Stub {
    add(): this {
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
    strokeCircle(): this {
      return this;
    }
    strokeRect(): this {
      return this;
    }
    strokeRoundedRect(): this {
      return this;
    }
  }

  class Scene {
    add = {
      container: () => new Stub(),
      graphics: () => new Stub(),
      text: () => new Stub(),
      zone: () => new Stub(),
    };
    scale = { width: 960, height: 600, on: () => undefined, off: () => undefined };
    input = {
      keyboard: {
        on: (event: string, handler: (native?: unknown) => void) => {
          state.keyHandlers.set(event, handler);
        },
        addCapture: () => undefined,
        removeAllListeners: () => undefined,
      },
      mouse: { disableContextMenu: () => undefined },
    };
    cameras = { main: { setBackgroundColor: () => undefined } };
    events = { once: () => undefined };
    time = { delayedCall: () => ({ remove: () => undefined }) };
    scene = { pause: () => undefined, resume: () => undefined };
  }

  return {
    default: {
      Scene,
      Scenes: { Events: { SHUTDOWN: "shutdown" } },
    },
  };
});

import { GameShell } from "../../shell/GameShell";
import { bunkerPrepperGame } from "./index";
import type { BunkerPrepperScene } from "./scene";
import type { BunkerSession } from "./session";

function mount(): { shell: GameShell; scene: BunkerPrepperScene } {
  const shell = new GameShell({
    title: bunkerPrepperGame.meta.name,
    chips: bunkerPrepperGame.meta.hud?.map((chip) => ({ key: chip.key, label: chip.label, value: chip.initial })),
    pad: bunkerPrepperGame.meta.pad ?? null,
  });
  const game = bunkerPrepperGame.create({ shell });
  const scene = game.scenes[0] as BunkerPrepperScene;
  scene.create();
  return { shell, scene };
}

function sessionOf(scene: BunkerPrepperScene): BunkerSession {
  return (scene as unknown as { session: BunkerSession }).session;
}

describe("bunker-prepper scene rendering", () => {
  it("mounts, renders and reacts to keyboard input without a canvas", () => {
    const { shell, scene } = mount();
    scene.update();

    state.keyHandlers.get("keydown-RIGHT")?.({ preventDefault: () => undefined });
    state.keyHandlers.get("keydown-B")?.();
    state.keyHandlers.get("keydown-T")?.();
    state.keyHandlers.get("keydown-I")?.();
    state.keyHandlers.get("keydown-N")?.();
    state.keyHandlers.get("keydown-ONE")?.();
    scene.update();

    const lastZone = state.zoneHandlers[state.zoneHandlers.length - 1];
    lastZone?.({ rightButtonDown: () => false });
    lastZone?.({ rightButtonDown: () => true });

    scene.setPaused(true);
    scene.setPaused(false);
    scene.restartLevel();
    expect(sessionOf(scene).levelIndex).toBeGreaterThanOrEqual(1);
    shell.destroy();
  });

  it("renders the compact layout and finishes a level through cheats", () => {
    const { shell, scene } = mount();
    const scale = (scene as unknown as { scale: { width: number; height: number } }).scale;
    scale.width = 420;
    scale.height = 700;
    scene.restartLevel();

    scene.cheat("res");
    scene.cheat("stats");
    scene.cheat("dig");
    scene.cheat("build");
    scene.cheat("stock");
    expect(shell.isDialogOpen("result")).toBe(true);

    scene.nextLevel();
    expect(shell.isDialogOpen("result")).toBe(false);
    expect(sessionOf(scene).levelIndex).toBeGreaterThanOrEqual(1);
    shell.destroy();
  });
});
