// @vitest-environment happy-dom
import { beforeEach, describe, expect, it, vi } from "vitest";

// happy-dom has no canvas, so Phaser is replaced by drawing stubs. This
// exercises mount/render/input/dialog code paths without a renderer.
const harness = vi.hoisted(() => ({
  keydown: null as null | ((event: unknown) => void),
  pointerdown: null as null | ((pointer: unknown) => void),
  resize: null as null | (() => void),
  shutdown: null as null | (() => void),
  pauses: 0,
}));

vi.mock("phaser", () => {
  const methods = [
    "add",
    "clear",
    "fillRect",
    "fillStyle",
    "removeAll",
    "setOrigin",
    "setPosition",
    "setText",
    "setVisible",
  ] as const;

  class Stub {
    [key: string]: unknown;
    constructor() {
      for (const name of methods) this[name] = () => this;
    }
    on(event: string, handler: (value?: unknown) => void): this {
      if (event === "pointerdown") harness.pointerdown = handler;
      return this;
    }
    setInteractive(): this {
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
    scale = {
      width: 960,
      height: 600,
      on: (event: string, handler: () => void, context?: unknown) => {
        if (event === "resize") harness.resize = context ? handler.bind(context) : handler;
      },
      off: () => undefined,
    };
    input = {
      on: (event: string, handler: (pointer: unknown) => void, context?: unknown) => {
        if (event === "pointerdown") harness.pointerdown = context ? handler.bind(context) : handler;
      },
      off: () => undefined,
      keyboard: {
        on: (event: string, handler: (event: unknown) => void, context?: unknown) => {
          if (event === "keydown") harness.keydown = context ? handler.bind(context) : handler;
        },
        off: () => undefined,
      },
      mouse: { disableContextMenu: () => undefined },
    };
    cameras = { main: { setBackgroundColor: () => undefined } };
    events = {
      once: (_event: string, callback: () => void) => {
        harness.shutdown = callback;
      },
    };
    scene = {
      pause: () => {
        harness.pauses += 1;
      },
      resume: () => {
        harness.pauses -= 1;
      },
    };
  }

  return { default: { Scene, Scenes: { Events: { SHUTDOWN: "shutdown" } } } };
});

import { GameShell } from "../../shell/GameShell";
import { clashVillageGame } from "./index";
import type { ClashVillageScene } from "./scene";
import { STORAGE_KEY } from "./session";

interface Mounted {
  shell: GameShell;
  scene: ClashVillageScene;
  game: ReturnType<typeof clashVillageGame.create>;
}

function mount(): Mounted {
  const shell = new GameShell({
    title: clashVillageGame.meta.name,
    chips: clashVillageGame.meta.hud?.map((chip) => ({
      key: chip.key,
      label: chip.label,
      value: chip.initial,
    })),
    pad: clashVillageGame.meta.pad ?? null,
  });
  const game = clashVillageGame.create({ shell });
  const scene = game.scenes[0] as ClashVillageScene;
  scene.create();
  return { shell, scene, game };
}

function sendKey(code: string, extra: Record<string, unknown> = {}): void {
  harness.keydown?.({
    code,
    target: null,
    preventDefault: () => undefined,
    ctrlKey: false,
    ...extra,
  });
}

describe("clash-village scene", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it("shows the resumed campaign level in the HUD level chip", () => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ schema: 1, campaign: { level: 100 } }));
    const { shell, scene } = mount();
    const levelChip = Array.from(shell.root.querySelectorAll(".shell-chip")).find(
      (chip) => chip.querySelector(".shell-chip-label")?.textContent?.toLowerCase() === "level",
    );
    expect(levelChip?.querySelector("b")?.textContent).toBe("100");
    expect(scene.session.levelIndex).toBe(100);
    shell.destroy();
  });

  it("mounts, renders and wires help/cheats/pause through the shell", () => {
    const { shell, scene, game } = mount();
    for (let frame = 0; frame < 40; frame += 1) scene.update(0, 16);
    expect(shell.root.querySelectorAll(".shell-chip b").length).toBeGreaterThan(0);
    expect(scene.session.state.phase).toBe("build");

    game.help?.();
    expect(shell.isDialogOpen("help")).toBe(true);
    game.cheats?.();
    expect(shell.isDialogOpen("cheats")).toBe(true);

    game.pause?.(true);
    expect(harness.pauses).toBe(1);
    game.pause?.(false);
    expect(harness.pauses).toBe(0);

    game.restart?.();
    expect(scene.session.state.mission).toBe(1);
    shell.destroy();
    harness.shutdown?.();
  });

  it("handles keyboard, pointer, heat/range toggles and a raid cycle", () => {
    const { shell, scene } = mount();
    sendKey("ArrowRight");
    sendKey("ArrowDown");
    sendKey("Enter");
    sendKey("KeyG");
    sendKey("KeyT");
    sendKey("KeyI");

    harness.pointerdown?.({ worldX: 12, worldY: 12 });

    scene.session.startAttack();
    scene.update(0, 16);
    sendKey("Digit2");
    sendKey("KeyD");
    sendKey("KeyF");
    sendKey("KeyX");
    expect(scene.session.state.phase).toBe("final");
    expect(shell.isDialogOpen("result")).toBe(true);

    shell.hideDialog("result");
    sendKey("KeyA");
    expect(scene.session.state.phase).toBe("build");
    shell.destroy();
  });

  it("opens every GBIS dialog tab and runs the self test button", () => {
    const { shell, scene, game } = mount();
    const gbis = game as unknown as { openGbis: (tab: string) => void };
    for (const tab of ["analysis", "generate", "optimize", "templates", "battles", "data"]) {
      gbis.openGbis(tab);
      expect(shell.isDialogOpen("gbis")).toBe(true);
    }
    const buttons = Array.from(shell.root.querySelectorAll(".shell-dialog-body button"));
    const selfTest = buttons.find((node) => node.textContent === "Run self test");
    (selfTest as HTMLButtonElement | undefined)?.click();
    expect(shell.root.textContent).toContain("Self test:");
    scene.refresh();
    shell.destroy();
  });

  it("renders the compact portrait layout", () => {
    const { shell, scene } = mount();
    const scale = (scene as unknown as { scale: { width: number; height: number } }).scale;
    scale.width = 420;
    scale.height = 720;
    harness.resize?.();
    scene.update(0, 16);
    expect(scene.session.state.phase).toBe("build");
    shell.destroy();
  });
});
