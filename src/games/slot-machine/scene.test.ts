// @vitest-environment happy-dom
import { beforeEach, describe, expect, it, vi } from "vitest";

// happy-dom has no canvas, so Phaser is replaced by tiny drawing stubs. This
// exercises the scene's layout, render, input and dialog code paths.
const state = vi.hoisted(() => ({
  keyHandlers: new Map<string, (event?: unknown) => void>(),
  resize: null as null | (() => void),
  timers: [] as Array<() => void>,
}));

vi.mock("phaser", () => {
  class Stub {
    x = 0;
    y = 0;
    add(): this {
      return this;
    }
    destroy(): void {}
    fillRect(): this {
      return this;
    }
    fillStyle(): this {
      return this;
    }
    on(): this {
      return this;
    }
    removeAll(): this {
      return this;
    }
    setAlpha(): this {
      return this;
    }
    setDepth(): this {
      return this;
    }
    setInteractive(): this {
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
    setText(): this {
      return this;
    }
    setVisible(): this {
      return this;
    }
  }

  class Scene {
    add = {
      container: () => new Stub(),
      graphics: () => new Stub(),
      text: (x: number, y: number) => Object.assign(new Stub(), { x, y }),
      tileSprite: () => new Stub(),
      zone: () => new Stub(),
    };
    textures = { exists: () => false, createCanvas: () => null };
    tweens = { add: () => ({ stop: () => undefined }) };
    scale = {
      width: 960,
      height: 640,
      on: (_event: string, handler: () => void, context?: unknown) => {
        state.resize = () => handler.call(context);
      },
      off: () => undefined,
    };
    input = {
      keyboard: {
        on: (event: string, handler: (native?: unknown) => void) => {
          state.keyHandlers.set(event, handler);
        },
        removeAllListeners: () => undefined,
      },
    };
    cameras = { main: { setBackgroundColor: () => undefined } };
    events = { once: () => undefined };
    time = {
      addEvent: () => ({ remove: () => undefined }),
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
import { slotMachineGame } from "./index";
import type { SlotMachineScene } from "./scene";
import type { SlotMachineSession } from "./session";

function mount(): { shell: GameShell; scene: SlotMachineScene } {
  const shell = new GameShell({
    title: slotMachineGame.meta.name,
    chips: slotMachineGame.meta.hud?.map((chip) => ({ key: chip.key, label: chip.label, value: chip.initial })),
    pad: slotMachineGame.meta.pad ?? null,
  });
  const game = slotMachineGame.create({ shell });
  const scene = game.scenes[0] as SlotMachineScene;
  scene.create();
  return { shell, scene };
}

function sessionOf(scene: SlotMachineScene): SlotMachineSession {
  return (scene as unknown as { session: SlotMachineSession }).session;
}

/** Run queued scene timers (coin toss, reel stops, bot turns) to completion. */
function drain(limit = 500): void {
  let guard = 0;
  while (state.timers.length && guard < limit) {
    guard += 1;
    state.timers.shift()?.();
  }
}

function press(key: string, event?: unknown): void {
  state.keyHandlers.get(key)?.(event);
}

describe("slot-machine scene rendering", () => {
  beforeEach(() => {
    state.timers.length = 0;
    state.keyHandlers.clear();
    state.resize = null;
  });

  it("mounts in pixel-art mode and plays a spin without a canvas", () => {
    expect(slotMachineGame.meta.pixelArt).toBe(true);
    const { shell, scene } = mount();
    drain();
    scene.update();

    press("keydown-SPACE", { preventDefault: () => undefined });
    drain();
    expect(sessionOf(scene).state?.spinSeq).toBeGreaterThanOrEqual(1);

    press("keydown-V");
    press("keydown-T");
    press("keydown-M");
    press("keydown-UP");
    press("keydown-DOWN");
    press("keydown-ONE");
    press("keydown-I");
    scene.update();

    // Re-render at a phone-sized viewport, then at a wide one.
    const scale = (scene as unknown as { scale: { width: number; height: number } }).scale;
    scale.width = 360;
    scale.height = 640;
    state.resize?.();
    scale.width = 1280;
    scale.height = 720;
    state.resize?.();

    scene.setPaused(true);
    scene.setPaused(false);
    shell.destroy();
  });

  it("keeps help, cheats and restart in the shared shell", () => {
    const { shell, scene } = mount();
    drain();

    press("keydown-H");
    expect(shell.isDialogOpen("help")).toBe(true);
    press("keydown-H");
    expect(shell.isDialogOpen("help")).toBe(false);

    press("keydown-C");
    expect(shell.isDialogOpen("cheats")).toBe(true);
    press("keydown-C");
    expect(shell.isDialogOpen("cheats")).toBe(false);

    press("keydown-R");
    expect(sessionOf(scene).state?.phase).toBe("playing");
    shell.destroy();
  });

  it("opens the result dialog from a cheat and restarts the level", () => {
    const { shell, scene } = mount();
    drain();

    scene.applyCheat("win");
    expect(shell.isDialogOpen("result")).toBe(true);
    scene.restartLevel();
    expect(shell.isDialogOpen("result")).toBe(false);
    expect(sessionOf(scene).state?.phase).toBe("playing");
    shell.destroy();
  });
});
