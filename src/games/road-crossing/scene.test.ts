// @vitest-environment happy-dom
import { describe, expect, it, vi } from "vitest";

// happy-dom has no canvas, so Phaser is replaced by tiny drawing stubs. This
// exercises mount, layout, render and input paths without a renderer.
const state = vi.hoisted(() => ({
  pointerHandlers: new Map<string, (...args: unknown[]) => void>(),
  keyHandlers: new Map<string, (event?: unknown) => void>(),
}));

vi.mock("phaser", () => {
  class CanvasTextureStub {
    key = "road-crossing-desk";
    context = {
      fillStyle: "#000000",
      fillRect: (..._args: unknown[]): void => undefined,
    };
    refresh(): this {
      return this;
    }
  }

  const texture = new CanvasTextureStub();

  class NodeStub {
    setDepth(..._args: unknown[]): this {
      return this;
    }
    setOrigin(..._args: unknown[]): this {
      return this;
    }
    setVisible(..._args: unknown[]): this {
      return this;
    }
    setPosition(..._args: unknown[]): this {
      return this;
    }
    setSize(..._args: unknown[]): this {
      return this;
    }
    setScale(..._args: unknown[]): this {
      return this;
    }
    setText(..._args: unknown[]): this {
      return this;
    }
    setColor(..._args: unknown[]): this {
      return this;
    }
    setAlpha(..._args: unknown[]): this {
      return this;
    }
    add(..._args: unknown[]): this {
      return this;
    }
    clear(): this {
      return this;
    }
    fillStyle(..._args: unknown[]): this {
      return this;
    }
    fillRect(..._args: unknown[]): this {
      return this;
    }
  }

  class SceneStub {
    add = {
      graphics: (..._args: unknown[]): NodeStub => new NodeStub(),
      text: (..._args: unknown[]): NodeStub => new NodeStub(),
      tileSprite: (..._args: unknown[]): NodeStub => new NodeStub(),
      container: (..._args: unknown[]): NodeStub => new NodeStub(),
    };
    scale = {
      width: 960,
      height: 600,
      on: (..._args: unknown[]): void => undefined,
      off: (..._args: unknown[]): void => undefined,
    };
    input = {
      on: (event: string, handler: (...args: unknown[]) => void, context?: unknown): void => {
        state.pointerHandlers.set(event, handler.bind(context));
      },
      off: (..._args: unknown[]): void => undefined,
      keyboard: {
        on: (event: string, handler: (event?: unknown) => void, context?: unknown): void => {
          state.keyHandlers.set(event, handler.bind(context));
        },
        off: (..._args: unknown[]): void => undefined,
      },
    };
    cameras = { main: { setBackgroundColor: (..._args: unknown[]): void => undefined } };
    events = { once: (..._args: unknown[]): void => undefined };
    textures = {
      exists: (): boolean => false,
      createCanvas: (..._args: unknown[]): CanvasTextureStub => texture,
    };
    tweens = { add: (): { stop: () => void } => ({ stop: () => undefined }) };
    time = {
      now: 0,
      delayedCall: (..._args: unknown[]): { remove: () => void } => ({ remove: () => undefined }),
    };
    scene = { pause: (): void => undefined, resume: (): void => undefined };
  }

  return {
    default: {
      Scene: SceneStub,
      Scenes: { Events: { SHUTDOWN: "shutdown" } },
    },
  };
});

import { GameShell } from "../../shell/GameShell";
import { roadCrossingGame } from "./index";
import type { RoadCrossingScene } from "./scene";

function mount(): { shell: GameShell; scene: RoadCrossingScene } {
  const shell = new GameShell({
    title: roadCrossingGame.meta.name,
    chips: roadCrossingGame.meta.hud?.map((chip) => ({
      key: chip.key,
      label: chip.label,
      value: chip.initial,
    })),
    pad: roadCrossingGame.meta.pad ?? null,
  });
  const game = roadCrossingGame.create({ shell });
  const scene = game.scenes[0] as RoadCrossingScene;
  scene.create();
  return { shell, scene };
}

function key(code: string): void {
  state.keyHandlers.get("keydown")?.({
    code,
    target: null,
    ctrlKey: false,
    metaKey: false,
    altKey: false,
    preventDefault: () => undefined,
  });
}

describe("road-crossing scene", () => {
  it("mounts, renders and handles hop keys", () => {
    const { shell, scene } = mount();
    scene.update(0, 16);
    key("Space");
    for (let step = 0; step < 240; step += 1) scene.update(step * 16, 16);
    key("ArrowUp");
    key("ArrowLeft");
    key("KeyR");
    scene.update(4000, 16);
    expect(shell.root.querySelector("[data-shell-stage]")).not.toBeNull();
    expect(roadCrossingGame.meta.pixelArt).toBe(true);
    shell.destroy();
  });

  it("opens help and cheats from the keyboard", () => {
    const { shell } = mount();
    key("KeyH");
    expect(shell.isDialogOpen("help")).toBe(true);
    key("KeyH");
    expect(shell.isDialogOpen("help")).toBe(false);
    key("KeyC");
    expect(shell.isDialogOpen("cheats")).toBe(true);
    key("KeyC");
    expect(shell.isDialogOpen("cheats")).toBe(false);
    shell.destroy();
  });

  it("routes pointer swipes, pauses and toggles the hint", () => {
    const { shell, scene } = mount();
    key("Space");
    for (let step = 0; step < 240; step += 1) scene.update(step * 16, 16);
    const pointer = { x: 480, y: 300 };
    state.pointerHandlers.get("pointerdown")?.(pointer);
    state.pointerHandlers.get("pointerup")?.({ x: 520, y: 300 });
    scene.setPaused(true);
    scene.setPaused(false);
    scene.hint();
    scene.update(4000, 16);
    shell.destroy();
  });

  it("snaps the board to whole pixels and only shows side panels when they fit", () => {
    const { shell, scene } = mount();
    const scale = (scene as unknown as { scale: { width: number; height: number } }).scale;
    const layout = (): void => (scene as unknown as { layout: () => void }).layout();
    const metrics = (): { scale: number; boardW: number; panelL: unknown; panelR: unknown } =>
      (scene as unknown as { metrics: { scale: number; boardW: number; panelL: unknown; panelR: unknown } })
        .metrics;

    // Phone: the board must fit the width, so a fraction below 1 is allowed.
    scale.width = 390;
    scale.height = 600;
    layout();
    expect(metrics().scale).toBeLessThan(1);
    expect(metrics().boardW).toBeLessThanOrEqual(382);
    expect(metrics().panelL).toBeNull();

    // Short laptop stage: 1x still fits because the canvas no longer carries
    // its own title bar, HUD and status row.
    scale.width = 1000;
    scale.height = 596;
    layout();
    expect(metrics().scale).toBe(1);

    // Wide stage: integer scale stays at 1 and both side panels appear.
    scale.width = 1440;
    scale.height = 860;
    layout();
    expect(metrics().scale).toBe(1);
    expect(metrics().panelL).not.toBeNull();
    expect(metrics().panelR).not.toBeNull();

    // Extra height buys a second pixel step instead of a stretched fraction.
    scale.width = 1440;
    scale.height = 1300;
    layout();
    expect(metrics().scale).toBe(2);

    // Narrow stage drops the panels before the board shrinks.
    scale.width = 800;
    scale.height = 700;
    layout();
    expect(metrics().scale).toBe(1);
    expect(metrics().panelL).toBeNull();

    shell.destroy();
  });
});
