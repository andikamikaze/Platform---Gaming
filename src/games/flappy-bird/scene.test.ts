// @vitest-environment happy-dom
import { describe, expect, it, vi } from "vitest";

// happy-dom has no canvas, so Phaser is replaced by tiny drawing stubs. This
// exercises mount, layout, render, input and dialog paths without a renderer.
vi.mock("phaser", () => {
  class Stub {
    clear(): this {
      return this;
    }
    fillStyle(): this {
      return this;
    }
    fillRect(): this {
      return this;
    }
    setOrigin(): this {
      return this;
    }
    setAlpha(): this {
      return this;
    }
    setText(): this {
      return this;
    }
    setFontSize(): this {
      return this;
    }
    setPosition(): this {
      return this;
    }
    setVisible(): this {
      return this;
    }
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
import { flappyBirdGame } from "./index";
import { DEATH_DELAY, STEP } from "./logic";
import type { FlappyBirdScene } from "./scene";

function mount(): { shell: GameShell; scene: FlappyBirdScene } {
  const shell = new GameShell({
    title: flappyBirdGame.meta.name,
    chips: flappyBirdGame.meta.hud?.map((chip) => ({
      key: chip.key,
      label: chip.label,
      value: chip.initial,
    })),
    pad: flappyBirdGame.meta.pad ?? null,
  });
  const game = flappyBirdGame.create({ shell });
  const scene = game.scenes[0] as FlappyBirdScene;
  scene.create();
  return { shell, scene };
}

describe("FlappyBirdScene", () => {
  it("mounts, lays out and wires the HUD", () => {
    const { shell, scene } = mount();
    expect(scene.session.state.phase).toBe("ready");
    expect(scene.menuData().actions.map((action) => action.id)).toContain("campaign");
    expect(scene.menuData().actions.map((action) => action.id)).toContain("endless");
    expect(shell.root.textContent).toContain("LEVEL");
  });

  it("flaps from pointer input and advances the fixed step", () => {
    const { scene } = mount();
    const input = scene.input as unknown as { emit: (event: string, ...args: unknown[]) => void };
    input.emit("pointerdown", { wasTouch: false, button: 0 });
    expect(scene.session.state.phase).toBe("play");
    const startY = scene.session.state.bird.y;
    scene.update(0, 34);
    expect(scene.session.state.bird.y).not.toBe(startY);
  });

  it("opens the shared help and cheat windows", () => {
    const { shell, scene } = mount();
    scene.toggleHelp();
    expect(shell.isDialogOpen("help")).toBe(true);
    scene.toggleHelp();
    expect(shell.isDialogOpen("help")).toBe(false);
    scene.toggleCheats();
    expect(shell.isDialogOpen("cheats")).toBe(true);
  });

  it("exposes a level picker for the shared cheat menu", () => {
    const { scene } = mount();
    const nav = scene.cheatLevels();
    expect(nav.level).toBe(1);
    nav.select(20);
    expect(scene.session.levelIndex).toBe(20);
    expect(scene.session.state.cheated).toBe(true);
  });

  it("pauses through the shell contract", () => {
    const { scene } = mount();
    expect(() => scene.setPaused(true)).not.toThrow();
    expect(() => scene.setPaused(false)).not.toThrow();
  });

  it("renders the endless result with a medal", () => {
    const { shell, scene } = mount();
    scene.session.start("endless");
    const st = scene.session.state;
    st.passed = 26;
    st.phase = "over";
    st.bird.alive = false;
    st.deadT = DEATH_DELAY;
    scene.session.advance(STEP);
    expect(shell.isDialogOpen("result")).toBe(true);
    expect(shell.root.textContent).toContain("MEDAL");
    expect(shell.root.textContent).toContain("Silver");
  });
});
