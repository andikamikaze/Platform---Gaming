// @vitest-environment happy-dom
import { describe, expect, it, vi } from "vitest";

// happy-dom has no canvas, so Phaser is replaced by tiny drawing stubs. This
// exercises mount, layout, render, spin and input code paths without a renderer.
const state = vi.hoisted(() => ({
  keyHandlers: new Map<string, (event?: unknown) => void>(),
  resize: null as null | (() => void),
  timers: [] as Array<() => void>,
  tweens: [] as Array<() => void>,
}));

vi.mock("phaser", () => {
  class Stub {
    add(): this {
      return this;
    }
    beginPath(): this {
      return this;
    }
    clear(): this {
      return this;
    }
    closePath(): this {
      return this;
    }
    fillCircle(): this {
      return this;
    }
    fillPath(): this {
      return this;
    }
    fillRect(): this {
      return this;
    }
    fillStyle(): this {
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
    on(): this {
      return this;
    }
    setAlpha(): this {
      return this;
    }
    setColor(): this {
      return this;
    }
    setFillStyle(): this {
      return this;
    }
    setFontSize(): this {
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
    setRadius(): this {
      return this;
    }
    setRotation(): this {
      return this;
    }
    setScale(): this {
      return this;
    }
    setSize(): this {
      return this;
    }
    setStrokeStyle(): this {
      return this;
    }
    setText(): this {
      return this;
    }
    setWordWrapWidth(): this {
      return this;
    }
    slice(): this {
      return this;
    }
    strokeCircle(): this {
      return this;
    }
    strokePath(): this {
      return this;
    }
  }

  class Scene {
    add = {
      circle: () => new Stub(),
      container: () => new Stub(),
      graphics: () => new Stub(),
      rectangle: () => new Stub(),
      text: () => new Stub(),
      tileSprite: () => new Stub(),
    };
    textures = { exists: () => true };
    scale = {
      width: 960,
      height: 600,
      on: (_event: string, handler: () => void) => {
        state.resize = handler;
      },
      off: () => undefined,
    };
    input = {
      keyboard: {
        on: (event: string, handler: (native?: unknown) => void, context?: unknown) => {
          state.keyHandlers.set(event, handler.bind(context));
        },
        off: () => undefined,
        addCapture: () => undefined,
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
    tweens = {
      add: (config: { onComplete?: () => void }) => {
        if (config.onComplete) state.tweens.push(config.onComplete);
        return { stop: () => undefined };
      },
    };
    scene = { pause: () => undefined, resume: () => undefined };
  }

  return {
    default: {
      Scene,
      Scenes: { Events: { SHUTDOWN: "shutdown" } },
      Math: { DegToRad: (degrees: number) => (degrees * Math.PI) / 180 },
    },
  };
});

import { GameShell } from "../../shell/GameShell";
import { luckyWheelGame } from "./index";
import type { LuckyWheelScene } from "./scene";

function mount(): { shell: GameShell; scene: LuckyWheelScene } {
  state.timers.length = 0;
  state.tweens.length = 0;
  state.keyHandlers.clear();
  globalThis.localStorage?.clear();
  const shell = new GameShell({
    title: luckyWheelGame.meta.name,
    chips: luckyWheelGame.meta.hud?.map((chip) => ({ key: chip.key, label: chip.label, value: chip.initial })),
    pad: luckyWheelGame.meta.pad ?? null,
  });
  const game = luckyWheelGame.create({ shell });
  const scene = game.scenes[0] as LuckyWheelScene;
  scene.create();
  return { shell, scene };
}

function press(code: string, key: string): void {
  state.keyHandlers.get("keydown")?.({
    code,
    key,
    target: null,
    repeat: false,
    ctrlKey: false,
    metaKey: false,
    altKey: false,
    preventDefault: () => undefined,
  });
}

function drainTimers(): void {
  let guard = 0;
  while (state.timers.length && guard < 100) {
    guard += 1;
    state.timers.shift()?.();
  }
}

describe("lucky-wheel scene mounting", () => {
  it("mounts, spins and resolves a scripted wedge", () => {
    const { shell, scene } = mount();
    const session = scene.session;
    expect(shell.isDialogOpen()).toBe(false);

    const spins = session.player.spins;
    (scene as unknown as { trySpin(): void }).trySpin();
    expect(session.player.spins).toBe(spins - 1);
    expect(session.phase).toBe("spinning");

    state.tweens.shift()?.();
    expect(session.phase).toBe("idle");
    expect(session.last?.idx).toBe(session.level.script[0]);
    scene.update();
    shell.destroy();
  });

  it("keeps help, cheats and pause in the shared shell", () => {
    const { shell, scene } = mount();
    press("KeyH", "h");
    expect(shell.isDialogOpen("help")).toBe(true);
    press("KeyH", "h");
    expect(shell.isDialogOpen("help")).toBe(false);

    press("KeyC", "c");
    expect(shell.isDialogOpen("cheats")).toBe(true);
    const spins = scene.session.player.spins;
    const cheatButtons = shell.root.querySelectorAll<HTMLElement>(
      '[data-overlay="dialog-cheats"] .cheat-action',
    );
    cheatButtons[1]?.click();
    expect(scene.session.player.spins).toBe(spins + 5);
    press("KeyC", "c");
    expect(shell.isDialogOpen("cheats")).toBe(false);

    scene.setPaused(true);
    scene.setPaused(false);
    press("KeyR", "r");
    press("KeyN", "n");
    press("KeyB", "b");
    press("KeyK", "k");
    shell.destroy();
  });

  it("relayouts narrow screens and opens the result dialog after a cheat clear", () => {
    const { shell, scene } = mount();
    const scale = (scene as unknown as { scale: { width: number; height: number } }).scale;
    scale.width = 420;
    scale.height = 700;
    state.resize?.();
    scene.update();

    expect(scene.applyCheat("coins")).toBe("ended");
    drainTimers();
    expect(shell.isDialogOpen("result")).toBe(true);
    const next = shell.root.querySelectorAll<HTMLElement>('[data-overlay="dialog-result"] .result-actions button');
    next[1]?.click();
    expect(shell.isDialogOpen("result")).toBe(false);
    expect(scene.session.levelIndex).toBe(2);
    shell.destroy();
  });
});
