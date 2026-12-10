// @vitest-environment happy-dom
import { beforeEach, describe, expect, it, vi } from "vitest";

// happy-dom has no canvas, so Phaser is replaced by tiny drawing stubs. This
// exercises the scene's create/update/dialog/input paths without a renderer.
const captured = vi.hoisted(() => ({
  keydown: [] as Array<(event: KeyboardEvent) => void>,
  pointerdown: [] as Array<() => void>,
}));

vi.mock("phaser", () => {
  class Node {
    children: Node[] = [];
    add(child: unknown): this {
      if (Array.isArray(child)) this.children.push(...(child as Node[]));
      else this.children.push(child as Node);
      return this;
    }
    removeAll(): this {
      this.children = [];
      return this;
    }
    destroy(): void {
      this.children = [];
    }
    setAlpha(): this {
      return this;
    }
    setOrigin(): this {
      return this;
    }
    setPosition(): this {
      return this;
    }
    setRotation(): this {
      return this;
    }
    setScale(): this {
      return this;
    }
    setStroke(): this {
      return this;
    }
    setText(): this {
      return this;
    }
    setVisible(): this {
      return this;
    }
    clear(): this {
      return this;
    }
    fillGradientStyle(): this {
      return this;
    }
    fillRoundedRect(): this {
      return this;
    }
    strokeRoundedRect(): this {
      return this;
    }
    lineStyle(): this {
      return this;
    }
    fillStyle(): this {
      return this;
    }
    fillCircle(): this {
      return this;
    }
    strokeCircle(): this {
      return this;
    }
    arc(): this {
      return this;
    }
    beginPath(): this {
      return this;
    }
    strokePath(): this {
      return this;
    }
    moveTo(): this {
      return this;
    }
    lineTo(): this {
      return this;
    }
    closePath(): this {
      return this;
    }
    fillPath(): this {
      return this;
    }
  }

  class Scene {
    add = {
      container: () => new Node(),
      graphics: () => new Node(),
      text: () => new Node(),
    };
    cameras = { main: { setBackgroundColor: () => undefined } };
    scale = { width: 900, height: 520, on: () => undefined, off: () => undefined };
    input = {
      on: (event: string, handler: (...args: unknown[]) => void, context?: unknown) => {
        if (event === "pointerdown") captured.pointerdown.push(handler.bind(context) as () => void);
      },
      off: () => undefined,
      keyboard: {
        on: (event: string, handler: (event: KeyboardEvent) => void, context?: unknown) => {
          if (event === "keydown") captured.keydown.push(handler.bind(context));
        },
        off: () => undefined,
      },
    };
    events = { once: () => undefined };
    scene = { pause: () => undefined, resume: () => undefined };
    tweens = { add: () => ({ stop: () => undefined }) };
    time = {
      now: 0,
      delayedCall: (_ms: number, callback: () => void) => {
        callback();
        return { remove: () => undefined };
      },
    };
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
import { knifeThrowGame } from "./index";
import type { KnifeThrowScene } from "./scene";

function mount(): {
  shell: GameShell;
  scene: KnifeThrowScene;
  game: ReturnType<typeof knifeThrowGame.create>;
} {
  const shell = new GameShell({
    title: knifeThrowGame.meta.name,
    chips: knifeThrowGame.meta.hud?.map((chip) => ({
      key: chip.key,
      label: chip.label,
      value: chip.initial,
    })),
    pad: knifeThrowGame.meta.pad ?? null,
  });
  const game = knifeThrowGame.create({ shell });
  const scene = game.scenes[0] as KnifeThrowScene;
  scene.create();
  return { shell, scene, game };
}

function tick(scene: KnifeThrowScene, frames: number, start = 0): number {
  let time = start;
  for (let frame = 0; frame < frames; frame += 1) {
    time += 16;
    scene.update(time, 16);
  }
  return time;
}

describe("knife-throw scene", () => {
  beforeEach(() => {
    localStorage.clear();
    captured.keydown.length = 0;
    captured.pointerdown.length = 0;
  });

  it("mounts and ticks without a canvas", () => {
    const { shell, scene, game } = mount();
    tick(scene, 240);
    expect(shell.root.querySelectorAll(".shell-chip b").length).toBeGreaterThan(0);
    game.help?.();
    expect(shell.isDialogOpen("help")).toBe(true);
    game.cheats?.();
    expect(shell.isDialogOpen("cheats")).toBe(true);
    game.pause?.(true);
    game.pause?.(false);
    game.restart?.();
    expect(shell.isDialogOpen("result")).toBe(false);
    shell.destroy();
  });

  it("throws with pointer and keyboard, then shows the game-over result", () => {
    const { shell, scene } = mount();
    // Freeze the log so every throw lands on the same angle: deterministic
    // sticks and clashes without depending on frame timing.
    const session = (scene as unknown as { session: { speed: number; hold: boolean } }).session;
    session.speed = 0;
    session.hold = false;
    let time = tick(scene, 1);
    const pointer = captured.pointerdown[0];
    expect(pointer).toBeTruthy();

    // First knife sticks; then three clashes in a row end the run.
    for (let attempt = 0; attempt < 4; attempt += 1) {
      pointer?.();
      time = tick(scene, 12, time);
    }
    expect(shell.isDialogOpen("result")).toBe(true);

    const key = captured.keydown[0];
    expect(key).toBeTruthy();
    key?.({ code: "KeyH", preventDefault: () => undefined, target: null } as unknown as KeyboardEvent);
    expect(shell.isDialogOpen("help")).toBe(true);
    shell.destroy();
  });

  it("toggles every cheat and shows the hint", () => {
    const { shell, scene } = mount();
    for (const key of ["lives", "slow", "aim", "ghost"] as const) {
      expect(scene.cheatOn(key)).toBe(false);
      expect(scene.toggleCheat(key)).toBe(true);
      expect(scene.cheatOn(key)).toBe(true);
      scene.toggleCheat(key);
    }
    scene.hint();
    scene.clearBoard();
    scene.skipLevel();
    scene.restartLevel();
    expect(shell.isPaused()).toBe(false);
    shell.destroy();
  });
});
