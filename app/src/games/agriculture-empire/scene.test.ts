// @vitest-environment happy-dom
import { describe, expect, it, vi } from "vitest";

// happy-dom has no canvas, so Phaser is replaced by tiny drawing stubs. This
// exercises layout, rendering and input code paths without a renderer.
const state = vi.hoisted(() => ({
  keydown: null as null | ((event: unknown) => void),
  zoneHandlers: [] as Array<() => void>,
  pointerDown: null as null | ((pointer: unknown) => void),
  pointerMove: null as null | ((pointer: unknown) => void),
  shutdown: null as null | (() => void),
  pauses: 0,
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
    on(event: string, handler: () => void): this {
      if (event === "pointerdown") state.zoneHandlers.push(handler);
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
    setText(): this {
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
        on: (event: string, handler: (event: unknown) => void, context?: unknown) => {
          if (event === "keydown") state.keydown = context ? handler.bind(context) : handler;
        },
        addCapture: () => undefined,
        removeAllListeners: () => undefined,
      },
      on: (event: string, handler: (...args: unknown[]) => void, context?: unknown) => {
        const bound = context ? handler.bind(context) : handler;
        if (event === "pointerdown") state.pointerDown = bound as (pointer: unknown) => void;
        if (event === "pointermove") state.pointerMove = bound as (pointer: unknown) => void;
      },
      off: () => undefined,
    };
    cameras = { main: { setBackgroundColor: () => undefined } };
    events = {
      once: (_event: string, callback: () => void) => {
        state.shutdown = callback.bind(this);
      },
    };
    time = { delayedCall: () => ({ remove: () => undefined }) };
    tweens = { add: () => undefined };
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
import { agricultureEmpireGame } from "./index";
import type { AgricultureSession } from "./session";
import type { AgricultureEmpireScene } from "./scene";

function mount(): { shell: GameShell; scene: AgricultureEmpireScene } {
  const shell = new GameShell({
    title: agricultureEmpireGame.meta.name,
    chips: agricultureEmpireGame.meta.hud?.map((chip) => ({
      key: chip.key,
      label: chip.label,
      value: chip.initial,
    })),
    pad: agricultureEmpireGame.meta.pad ?? null,
  });
  const game = agricultureEmpireGame.create({ shell });
  const scene = game.scenes[0] as AgricultureEmpireScene;
  scene.create();
  return { shell, scene };
}

function sessionOf(scene: AgricultureEmpireScene): AgricultureSession {
  return (scene as unknown as { session: AgricultureSession }).session;
}

function key(code: string): void {
  state.keydown?.({
    code,
    preventDefault: () => undefined,
    target: null,
    ctrlKey: false,
    metaKey: false,
    altKey: false,
  });
}

describe("agriculture-empire scene", () => {
  it("mounts and reacts to pointer, keyboard and pad input", () => {
    const { shell, scene } = mount();
    scene.update(0, 16);

    // Board coordinates for the default 960x600 layout: the board starts at
    // x≈237, y≈46 with 81px cells.
    state.pointerMove?.({ worldX: 300, worldY: 100, wasTouch: false });
    state.pointerMove?.({ worldX: 300, worldY: 100, wasTouch: true });
    state.pointerDown?.({ worldX: 300, worldY: 100 });

    key("Digit2");
    key("ArrowRight");
    key("ArrowDown");
    key("Enter");
    key("Space");
    key("KeyR");

    key("KeyH");
    expect(shell.isDialogOpen("help")).toBe(true);
    shell.hideDialog("help");
    key("KeyC");
    expect(shell.isDialogOpen("cheats")).toBe(true);
    shell.hideDialog("cheats");

    // The first toolbar zone selects the wheat seed.
    state.zoneHandlers[0]?.();
    expect(sessionOf(scene).state.tool).toBe("wheat");

    const pad = shell.root.querySelector<HTMLButtonElement>('[data-control="corn"]');
    pad?.dispatchEvent(new Event("pointerdown"));
    scene.update(0, 16);
    expect(sessionOf(scene).state.tool).toBe("corn");

    scene.setPaused(true);
    expect(state.pauses).toBe(1);
    scene.setPaused(false);
    expect(state.pauses).toBe(0);

    state.shutdown?.();
    shell.destroy();
  });

  it("handles a cheated win and restarts from the result dialog", () => {
    const { shell, scene } = mount();
    scene.runCheat("win");
    expect(shell.isDialogOpen("result")).toBe(true);
    expect(sessionOf(scene).state.phase).toBe("over");

    // A cheated win does not advance the campaign.
    scene.nextLevel();
    expect(shell.isDialogOpen("result")).toBe(false);
    expect(sessionOf(scene).levelIndex).toBe(1);
    shell.destroy();
  });

  it("shows the result dialog when a clean run reaches its target", () => {
    const { shell, scene } = mount();
    const session = sessionOf(scene);
    session.state.money = session.level.targetMoney + 100;
    session.selectTool("wheat");
    session.interactAt(0);
    session.tick(3000);
    session.selectTool("harvest");
    session.interactAt(0);

    expect(shell.isDialogOpen("result")).toBe(true);
    expect(session.unlocked).toBe(2);
    shell.destroy();
  });
});
