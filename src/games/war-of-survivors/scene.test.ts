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
      tileSprite: () => new Stub(),
      zone: () => new Stub(),
    };
    // The scene only asks whether a cached pattern texture exists; returning
    // true skips canvas creation, which happy-dom cannot do.
    textures = { exists: () => true };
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
import { warOfSurvivorsGame } from "./index";
import type { WarOfSurvivorsScene } from "./scene";
import type { WarSession } from "./session";

function mount(): { shell: GameShell; scene: WarOfSurvivorsScene } {
  const shell = new GameShell({
    title: warOfSurvivorsGame.meta.name,
    chips: warOfSurvivorsGame.meta.hud?.map((chip) => ({
      key: chip.key,
      label: chip.label,
      value: chip.initial,
    })),
    pad: warOfSurvivorsGame.meta.pad ?? null,
  });
  const game = warOfSurvivorsGame.create({ shell });
  const scene = game.scenes[0] as WarOfSurvivorsScene;
  scene.create();
  return { shell, scene };
}

function sessionOf(scene: WarOfSurvivorsScene): WarSession {
  return (scene as unknown as { session: WarSession }).session;
}

describe("war-of-survivors scene rendering", () => {
  it("mounts, renders and reacts to keyboard and pointer input without a canvas", () => {
    const { shell, scene } = mount();
    scene.update();

    state.keyHandlers.get("keydown-RIGHT")?.();
    state.keyHandlers.get("keydown-ONE")?.();
    state.keyHandlers.get("keydown-Z")?.();
    state.keyHandlers.get("keydown-I")?.();
    state.keyHandlers.get("keydown-ENTER")?.();
    scene.update();

    const lastZone = state.zoneHandlers[state.zoneHandlers.length - 1];
    lastZone?.({ rightButtonDown: () => false });

    scene.setPaused(true);
    scene.setPaused(false);
    scene.restartLevel();
    expect(sessionOf(scene).levelIndex).toBeGreaterThanOrEqual(1);
    shell.destroy();
  });

  it("binds bunker keys to survivor actions", () => {
    const { shell, scene } = mount();
    const session = sessionOf(scene);
    state.keyHandlers.get("keydown-G")?.();
    expect(session.state.party.some((p) => p.action.type === "dig")).toBe(true);
    state.keyHandlers.get("keydown-B")?.();
    expect(session.state.party.some((p) => p.action.type === "build")).toBe(true);
    state.keyHandlers.get("keydown-T")?.();
    expect(session.state.party.some((p) => p.action.type === "scout")).toBe(true);
    shell.destroy();
  });

  it("renders the compact layout and finishes a level through cheats", () => {    const { shell, scene } = mount();
    const scale = (scene as unknown as { scale: { width: number; height: number } }).scale;
    scale.width = 420;
    scale.height = 700;
    scene.restartLevel();

    scene.cheat("supply");
    scene.cheat("heal");
    scene.cheat("feed");
    scene.cheat("rest");
    scene.cheat("boards");
    scene.cheat("win");
    expect(shell.isDialogOpen("result")).toBe(true);

    scene.nextLevel();
    expect(shell.isDialogOpen("result")).toBe(false);
    expect(sessionOf(scene).levelIndex).toBeGreaterThanOrEqual(1);
    shell.destroy();
  });
});
