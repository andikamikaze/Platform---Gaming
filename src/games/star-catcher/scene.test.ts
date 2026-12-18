// @vitest-environment happy-dom
import { beforeEach, describe, expect, it, vi } from "vitest";

// happy-dom has no canvas, so Phaser is replaced by tiny drawing stubs. This
// exercises the scene's mount, layout, render and dialog code paths without a
// renderer, covering the #/play/star-catcher wiring.
vi.mock("phaser", () => {
  class Stub {
    clear(): this { return this; }
    fillStyle(): this { return this; }
    fillRect(): this { return this; }
    setOrigin(): this { return this; }
    setAlpha(): this { return this; }
    setText(): this { return this; }
    setFontSize(): this { return this; }
    setPosition(): this { return this; }
    setVisible(): this { return this; }
  }

  class Emitter {
    private listeners = new Map<string, Array<{ fn: (...args: unknown[]) => void; ctx: unknown }>>();

    on(event: string, fn: (...args: unknown[]) => void, ctx?: unknown): void {
      const list = this.listeners.get(event) ?? [];
      list.push({ fn, ctx });
      this.listeners.set(event, list);
    }

    off(): void {}

    emit(event: string, ...args: unknown[]): void {
      for (const { fn, ctx } of this.listeners.get(event) ?? []) fn.apply(ctx, args);
    }
  }

  class Input extends Emitter {
    keyboard = new Emitter();
  }

  class Scene {
    add = { graphics: () => new Stub(), text: () => new Stub() };
    scale = { width: 800, height: 600, on: () => undefined, off: () => undefined };
    input = new Input();
    cameras = { main: { setBackgroundColor: () => undefined } };
    events = { once: () => undefined };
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
import { starCatcherGame } from "./index";
import { ARENA_W } from "./logic";
import type { StarCatcherScene } from "./scene";

function mount(): { shell: GameShell; scene: StarCatcherScene } {
  const shell = new GameShell({
    title: starCatcherGame.meta.name,
    chips: starCatcherGame.meta.hud?.map((chip) => ({
      key: chip.key,
      label: chip.label,
      value: chip.initial,
    })),
    pad: starCatcherGame.meta.pad ?? null,
  });
  const game = starCatcherGame.create({ shell });
  const scene = game.scenes[0] as StarCatcherScene;
  scene.create();
  return { shell, scene };
}

function startMode(scene: StarCatcherScene, id: "solo" | "duel"): void {
  scene.menuData().actions.find((action) => action.id === id)?.onSelect?.();
}

function tick(scene: StarCatcherScene, frames: number): void {
  for (let i = 0; i < frames; i += 1) scene.update(i * 16, 16);
}

type StubEmitter = { emit: (event: string, ...args: unknown[]) => void };

interface PointerOptions {
  left?: boolean;
  right?: boolean;
  touch?: boolean;
}

function pointer(
  scene: StarCatcherScene,
  event: string,
  x: number,
  y: number,
  opts: PointerOptions = {},
): void {
  const left = opts.left ?? false;
  const right = opts.right ?? false;
  (scene.input as unknown as StubEmitter).emit(event, {
    x,
    y,
    isDown: left || right,
    wasTouch: opts.touch ?? false,
    button: right ? 2 : 0,
    leftButtonDown: () => left,
    rightButtonDown: () => right,
  });
}

function hover(scene: StarCatcherScene, x: number, y: number): void {
  pointer(scene, "pointermove", x, y);
}

function pressKey(scene: StarCatcherScene, code: string): void {
  (scene.input.keyboard as unknown as StubEmitter).emit("keydown", { code, target: null, repeat: false });
}

describe("star-catcher scene", () => {
  beforeEach(() => localStorage.clear());

  it("mounts the play route pieces and starts a solo run", () => {
    const { shell, scene } = mount();
    expect(starCatcherGame.meta.pixelArt).toBe(true);
    expect(scene.menuData().actions.some((action) => action.id === "solo")).toBe(true);
    startMode(scene, "solo");
    tick(scene, 180);
    expect(scene.session.mode).toBe("solo");
    expect(scene.session.state.phase).not.toBe("over");
    expect(shell.root.querySelector("[data-shell-stage]")).not.toBeNull();
    shell.destroy();
  });

  it("starts a race against the bot and renders both ships", () => {
    const { shell, scene } = mount();
    startMode(scene, "duel");
    tick(scene, 240);
    expect(scene.session.mode).toBe("duel");
    expect(scene.session.state.ships).toHaveLength(2);
    shell.destroy();
  });

  it("runs the help, cheat and result dialogs", () => {
    const { shell, scene } = mount();
    startMode(scene, "solo");
    scene.toggleHelp();
    expect(shell.isDialogOpen("help")).toBe(true);
    shell.hideDialog("help");
    scene.toggleCheats();
    expect(shell.isDialogOpen("cheats")).toBe(true);
    shell.hideDialog("cheats");

    const state = scene.session.state;
    state.phase = "over";
    state.result = { kind: "over", winner: null, reason: "Test over." };
    tick(scene, 1);
    expect(shell.isDialogOpen("result")).toBe(true);
    scene.restartLevel();
    expect(shell.isDialogOpen("result")).toBe(false);
    shell.destroy();
  });

  it("steers toward the hovering pointer when idle", () => {
    const { shell, scene } = mount();
    startMode(scene, "solo");
    hover(scene, 700, 300);
    tick(scene, 110);
    const ship = scene.session.state.ships[0];
    expect(scene.session.state.phase).toBe("play");
    expect(ship?.x).toBeGreaterThan(ARENA_W / 2);
    expect(ship?.vx).toBeGreaterThan(0);
    shell.destroy();
  });

  it("keeps keyboard steering ahead of the hovering pointer", () => {
    const { shell, scene } = mount();
    startMode(scene, "solo");
    hover(scene, 700, 300);
    pressKey(scene, "ArrowLeft");
    tick(scene, 110);
    const ship = scene.session.state.ships[0];
    expect(ship?.vx).toBeLessThan(0);
    shell.destroy();
  });

  it("boosts while the left mouse button is held", () => {
    const { shell, scene } = mount();
    startMode(scene, "solo");
    tick(scene, 110);
    pointer(scene, "pointerdown", 700, 300, { left: true });
    tick(scene, 5);
    const ship = scene.session.state.ships[0];
    expect(ship?.boost).toBeLessThan(1);
    shell.destroy();
  });

  it("fires on right click toward the pointer", () => {
    const { shell, scene } = mount();
    startMode(scene, "solo");
    tick(scene, 110);
    pointer(scene, "pointerdown", 700, 300, { right: true });
    tick(scene, 5);
    const bullet = scene.session.state.bullets[0];
    expect(bullet).toBeDefined();
    expect(bullet?.vx).toBeGreaterThan(0);
    shell.destroy();
  });
});
