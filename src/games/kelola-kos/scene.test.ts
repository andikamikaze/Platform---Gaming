// @vitest-environment happy-dom
import { describe, expect, it, vi } from "vitest";

// happy-dom has no canvas, so Phaser is replaced by tiny drawing stubs. This
// exercises layout/render/input code paths without a renderer.
const state = vi.hoisted(() => ({
  keyHandlers: new Map<string, (event?: unknown) => void>(),
  inputHandlers: new Map<string, Array<(...args: unknown[]) => void>>(),
  zoneHandlers: [] as Array<(pointer?: unknown) => void>,
  shutdown: null as null | (() => void),
  pauses: 0,
}));

vi.mock("phaser", () => {
  class Stub {
    y = 0;
    kind: string;
    constructor(kind = "generic") {
      this.kind = kind;
    }
    add(): this {
      return this;
    }
    removeAll(): this {
      return this;
    }
    setMask(): this {
      return this;
    }
    setVisible(): this {
      return this;
    }
    fillStyle(): this {
      return this;
    }
    lineStyle(): this {
      return this;
    }
    fillRect(): this {
      return this;
    }
    fillRoundedRect(): this {
      return this;
    }
    strokeRoundedRect(): this {
      return this;
    }
    fillGradientStyle(): this {
      return this;
    }
    createGeometryMask(): object {
      return {};
    }
    setOrigin(): this {
      return this;
    }
    setScale(): this {
      return this;
    }
    setFillStyle(): this {
      return this;
    }
    setText(): this {
      return this;
    }
    setInteractive(): this {
      return this;
    }
    on(event: string, handler: (...args: unknown[]) => void): this {
      if (this.kind === "zone" && event === "pointerdown") state.zoneHandlers.push(handler);
      return this;
    }
    destroy(): void {}
  }

  class Scene {
    add = {
      container: () => new Stub("container"),
      graphics: () => new Stub("graphics"),
      text: () => new Stub("text"),
      rectangle: () => new Stub("rectangle"),
      zone: () => new Stub("zone"),
    };
    scale = { width: 960, height: 640, on: () => undefined, off: () => undefined };
    input = {
      keyboard: {
        on: (event: string, handler: (event?: unknown) => void) => state.keyHandlers.set(event, handler),
        addCapture: () => undefined,
        removeAllListeners: () => undefined,
      },
      mouse: { disableContextMenu: () => undefined },
      on: (event: string, handler: (...args: unknown[]) => void) => {
        const list = state.inputHandlers.get(event) ?? [];
        list.push(handler);
        state.inputHandlers.set(event, list);
      },
      off: () => undefined,
      setDefaultCursor: () => undefined,
    };
    cameras = {
      main: {
        zoom: 1,
        setBackgroundColor: () => undefined,
        setZoom: () => undefined,
        centerOn: () => undefined,
      },
    };
    events = {
      once: (_event: string, callback: () => void) => {
        state.shutdown = callback;
      },
    };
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
import { kelolaKosGame } from "./index";
import type { KelolaKosScene } from "./scene";
import type { KelolaKosSession } from "./session";

function mount(): { shell: GameShell; scene: KelolaKosScene } {
  const shell = new GameShell({
    title: kelolaKosGame.meta.name,
    chips: kelolaKosGame.meta.hud?.map((chip) => ({
      key: chip.key,
      label: chip.label,
      value: chip.initial,
    })),
    pad: kelolaKosGame.meta.pad ?? null,
  });
  const game = kelolaKosGame.create({ shell });
  const scene = game.scenes[0] as KelolaKosScene;
  scene.create();
  return { shell, scene };
}

function sessionOf(scene: KelolaKosScene): KelolaKosSession {
  return (scene as unknown as { session: KelolaKosSession }).session;
}

function click(x: number, y: number): void {
  const pointer = { worldX: x, worldY: y, x, y };
  state.zoneHandlers[0]?.(pointer);
  for (const handler of state.inputHandlers.get("pointerup") ?? []) handler(pointer);
}

function key(event: string): void {
  state.keyHandlers.get(event)?.({ preventDefault: () => undefined });
}

describe("kelola-kos scene", () => {
  it("mounts, renders every tab and reacts to pointer and keyboard input", () => {
    const { shell, scene } = mount();
    scene.update(0, 16);

    // 9 tabs: 3 columns x 3 rows starting at (628, 62).
    for (let index = 0; index < 9; index += 1) {
      const column = index % 3;
      const row = Math.floor(index / 3);
      click(628 + column * 106 + 50, 62 + row * 32 + 14);
      scene.update(0, 16);
    }
    // Back to Bangun, then scroll the panel down and up.
    click(628 + 50, 62 + 14);
    click(935, 615);
    click(909, 615);
    scene.update(0, 16);

    // Room 0 is occupied: opens the room dialog, then closes it.
    click(64, 528);
    expect((scene as unknown as { modal: unknown }).modal).not.toBeNull();
    click(674, 176);
    expect((scene as unknown as { modal: unknown }).modal).toBeNull();

    // Bottom bar: collect all, tariff down/up.
    click(136, 616);
    click(290, 616);
    click(462, 616);
    expect(sessionOf(scene).state.baseRent).toBe(300_000);

    // Keyboard shortcuts.
    for (const event of ["keydown-LEFT", "keydown-RIGHT", "keydown-UP", "keydown-DOWN", "keydown-C", "keydown-EQUALS", "keydown-MINUS", "keydown-ONE"]) {
      key(event);
    }
    scene.update(0, 16);

    // Wheel over the panel only.
    for (const handler of state.inputHandlers.get("wheel") ?? []) {
      handler({ worldX: 800, worldY: 400 }, {}, 0, 120);
      handler({ worldX: 10, worldY: 10 }, {}, 0, 120);
    }

    scene.setPaused(true);
    expect(state.pauses).toBe(1);
    scene.setPaused(false);
    expect(state.pauses).toBe(0);

    scene.restartLevel();
    expect(sessionOf(scene).levelIndex).toBeGreaterThanOrEqual(1);

    state.shutdown?.();
    shell.destroy();
  });

  it("opens the result dialog on a win and moves to the next level", () => {
    const { shell, scene } = mount();
    const session = sessionOf(scene);
    session.state.stats.income = session.level.targetMoney;
    session.tick(0.1);
    expect(session.run.done).toBe(true);
    expect(session.run.won).toBe(true);
    expect(shell.isDialogOpen("result")).toBe(true);

    scene.nextLevel();
    expect(shell.isDialogOpen("result")).toBe(false);
    expect(sessionOf(scene).levelIndex).toBeGreaterThanOrEqual(2);
    shell.destroy();
  });

  it("applies the remaining cheats", () => {
    const { shell, scene } = mount();
    const session = sessionOf(scene);
    const money = session.state.money;
    scene.cheat("money");
    expect(session.state.money).toBeGreaterThan(money);
    scene.cheat("facilities");
    expect(session.state.fac.every((level) => level === 5)).toBe(true);
    scene.cheat("fill");
    expect(session.state.rooms.filter((room) => room.t).length).toBe(session.state.rooms.length);
    scene.cheat("mood");
    expect(session.state.rooms.every((room) => !room.t || room.t.mood === 100)).toBe(true);
    expect(session.cheated).toBe(true);
    shell.destroy();
  });
});
