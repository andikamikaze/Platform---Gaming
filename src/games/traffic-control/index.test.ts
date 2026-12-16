// @vitest-environment happy-dom
import { describe, expect, it, vi } from "vitest";

// happy-dom has no canvas, so Phaser is replaced by tiny drawing stubs. This
// exercises the scene wiring, HUD, dialogs and input without a renderer.
const state = vi.hoisted(() => ({
  keyHandler: null as ((event: unknown) => void) | null,
  pointerHandler: null as ((pointer?: unknown) => void) | null,
  shutdown: null as (() => void) | null,
  paused: false,
}));

vi.mock("phaser", () => {
  class Stub {
    add(): this {
      return this;
    }
    clear(): this {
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
    lineBetween(): this {
      return this;
    }
    lineStyle(): this {
      return this;
    }
    setAlpha(): this {
      return this;
    }
    setDepth(): this {
      return this;
    }
    setOrigin(): this {
      return this;
    }
    setPosition(): this {
      return this;
    }
    setScale(): this {
      return this;
    }
    setText(): this {
      return this;
    }
    setVisible(): this {
      return this;
    }
    strokeCircle(): this {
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
      tileSprite: () => new Stub(),
    };
    textures = { exists: () => true };
    scale = { width: 960, height: 720, on: () => undefined, off: () => undefined };
    input = {
      on: (event: string, handler: (pointer?: unknown) => void, context?: unknown) => {
        if (event === "pointerdown") state.pointerHandler = handler.bind(context);
      },
      off: () => undefined,
      keyboard: {
        on: (event: string, handler: (native?: unknown) => void, context?: unknown) => {
          if (event === "keydown") state.keyHandler = handler.bind(context);
        },
        addCapture: () => undefined,
        removeAllListeners: () => undefined,
      },
    };
    cameras = { main: { setBackgroundColor: () => undefined, flash: () => undefined } };
    events = {
      once: (_event: string, handler: () => void) => {
        state.shutdown = handler;
      },
    };
    time = { delayedCall: () => ({ remove: () => undefined }) };
    scene = {
      pause: () => {
        state.paused = true;
      },
      resume: () => {
        state.paused = false;
      },
    };
  }

  return { default: { Scene, Scenes: { Events: { SHUTDOWN: "shutdown" } } } };
});

import { GameShell } from "../../shell/GameShell";
import { trafficControlGame } from "./index";
import type { TrafficScene } from "./scene";
import type { TrafficSession } from "./session";

function mount(): { shell: GameShell; game: ReturnType<typeof trafficControlGame.create>; scene: TrafficScene } {
  const shell = new GameShell({
    title: trafficControlGame.meta.name,
    chips: trafficControlGame.meta.hud?.map((chip) => ({
      key: chip.key,
      label: chip.label,
      value: chip.initial,
    })),
    pad: trafficControlGame.meta.pad ?? null,
  });
  const game = trafficControlGame.create({ shell });
  const scene = game.scenes[0] as TrafficScene;
  scene.create();
  return { shell, game, scene };
}

function sessionOf(scene: TrafficScene): TrafficSession {
  return (scene as unknown as { session: TrafficSession }).session;
}

function press(code: string, key: string, target: EventTarget | null = null): void {
  state.keyHandler?.({ code, key, target, preventDefault: () => undefined });
}

describe("traffic-control game wiring", () => {
  it("mounts the shell HUD, pad, intro dialog and scene", () => {
    const { shell } = mount();
    expect(trafficControlGame.meta.id).toBe("traffic-control");
    expect(trafficControlGame.meta.maxPlayers).toBe(1);
    expect(shell.root.querySelectorAll(".shell-chip")).toHaveLength(7);
    // No d-pad: only the two action buttons.
    expect(shell.root.querySelectorAll(".shell-key")).toHaveLength(2);
    expect(shell.isDialogOpen("intro")).toBe(true);
  });

  it("starts from the intro, switches by keyboard, pointer and pad", () => {
    const { shell, scene } = mount();
    const session = sessionOf(scene);
    expect(session.state.phase).toBe("intro");

    press("Space", " ");
    expect(shell.isDialogOpen("intro")).toBe(false);
    expect(session.state.phase).toBe("running");

    press("Space", " ");
    expect(session.state.yellow).toBeGreaterThan(0);

    // Let the yellow finish, then switch from the junction pointer handler.
    for (let i = 0; i < 90; i += 1) scene.update(0, 16);
    expect(session.state.yellow).toBe(0);
    state.pointerHandler?.();
    expect(session.state.yellow).toBeGreaterThan(0);

    for (let i = 0; i < 90; i += 1) scene.update(0, 16);
    const switchButton = shell.root.querySelector('[data-control="switch"]') as HTMLElement | null;
    expect(switchButton).not.toBeNull();
    switchButton?.dispatchEvent(new Event("pointerdown"));
    scene.update(0, 16);
    expect(session.state.yellow).toBeGreaterThan(0);
  });

  it("opens help and cheats, toggles a cheat and restarts", () => {
    const { shell, game, scene } = mount();
    const session = sessionOf(scene);
    press("Space", " ");
    game.help?.();
    expect(shell.isDialogOpen("help")).toBe(true);
    press("KeyH", "h");
    expect(shell.isDialogOpen("help")).toBe(false);

    game.cheats?.();
    expect(shell.isDialogOpen("cheats")).toBe(true);
    const toggle = shell.root.querySelector(
      '[data-overlay="dialog-cheats"] [data-cheat-key="toggles/ghost"] .cheat-toggle-option[aria-pressed="false"]',
    ) as HTMLButtonElement | null;
    expect(toggle).not.toBeNull();
    toggle?.click();
    expect(session.cheatEnabled("ghost")).toBe(true);
    expect(session.cheated).toBe(true);
    const active = shell.root.querySelector(
      '[data-overlay="dialog-cheats"] [data-cheat-key="toggles/ghost"] .cheat-toggle-option[aria-pressed="true"]',
    );
    expect(active?.textContent).toBe("On");

    game.restart?.();
    expect(session.state.passed).toBe(0);
    expect(session.cheated).toBe(false);
  });

  it("pauses through the shell and hints from the pad", () => {
    const { shell, game, scene } = mount();
    press("Space", " ");
    game.pause?.(true);
    expect(state.paused).toBe(true);
    game.pause?.(false);
    expect(state.paused).toBe(false);

    const hintButton = shell.root.querySelector('[data-control="hint"]') as HTMLElement | null;
    expect(hintButton).not.toBeNull();
    hintButton?.dispatchEvent(new Event("pointerdown"));
    scene.update(0, 16);
    // The hint toast is created on demand; reaching here without throwing is the assertion.
    expect(sessionOf(scene).hint().text.length).toBeGreaterThan(0);
  });

  it("renders every signal phase plus the jam and crash overlays", () => {
    const { scene } = mount();
    const session = sessionOf(scene);
    // The intro dialog keeps the simulation frozen, so only the view runs.
    session.state.green = "ew";
    session.state.yellow = 400;
    expect(() => scene.update(0, 16)).not.toThrow();
    session.state.yellow = 0;
    session.state.gridlock = true;
    session.state.jamLane = "wb";
    session.state.crash = true;
    session.state.crashPos = { x: 480, y: 410 };
    expect(() => scene.update(0, 16)).not.toThrow();
  });

  it("cleans up on scene shutdown", () => {
    mount();
    expect(state.shutdown).not.toBeNull();
    state.shutdown?.();
  });
});
