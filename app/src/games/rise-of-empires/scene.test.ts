// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from "vitest";

// happy-dom has no canvas, so Phaser is replaced by tiny drawing stubs. This
// exercises layout/render/input code paths without a renderer.
const state = vi.hoisted(() => ({
  pointerHandlers: new Map<string, (pointer?: unknown) => void>(),
  keyHandlers: new Map<string, (event?: unknown) => void>(),
}));

vi.mock("phaser", () => {
  class NodeStub {
    visible = true;
    text = "";
    setDepth(..._args: unknown[]): this {
      return this;
    }
    setOrigin(..._args: unknown[]): this {
      return this;
    }
    setVisible(...args: unknown[]): this {
      this.visible = Boolean(args[0]);
      return this;
    }
    setPosition(..._args: unknown[]): this {
      return this;
    }
    setFontSize(..._args: unknown[]): this {
      return this;
    }
    setColor(..._args: unknown[]): this {
      return this;
    }
    setAlpha(..._args: unknown[]): this {
      return this;
    }
    setWordWrapWidth(..._args: unknown[]): this {
      return this;
    }
    setText(...args: unknown[]): this {
      this.text = String(args[0] ?? "");
      return this;
    }
    destroy(): void {}
    clear(): this {
      return this;
    }
    fillStyle(..._args: unknown[]): this {
      return this;
    }
    lineStyle(..._args: unknown[]): this {
      return this;
    }
    beginPath(..._args: unknown[]): this {
      return this;
    }
    closePath(..._args: unknown[]): this {
      return this;
    }
    moveTo(..._args: unknown[]): this {
      return this;
    }
    lineTo(..._args: unknown[]): this {
      return this;
    }
    fillPath(..._args: unknown[]): this {
      return this;
    }
    strokePath(..._args: unknown[]): this {
      return this;
    }
    arc(..._args: unknown[]): this {
      return this;
    }
    fillRect(..._args: unknown[]): this {
      return this;
    }
    fillRoundedRect(..._args: unknown[]): this {
      return this;
    }
    strokeCircle(..._args: unknown[]): this {
      return this;
    }
    fillCircle(..._args: unknown[]): this {
      return this;
    }
    fillTriangle(..._args: unknown[]): this {
      return this;
    }
    lineBetween(..._args: unknown[]): this {
      return this;
    }
  }

  class CameraStub {
    setBackgroundColor(..._args: unknown[]): this {
      return this;
    }
  }

  class SceneStub {
    add = {
      graphics: (..._args: unknown[]): NodeStub => new NodeStub(),
      text: (..._args: unknown[]): NodeStub => new NodeStub(),
    };
    scale = {
      width: 960,
      height: 600,
      on: (..._args: unknown[]): void => undefined,
      off: (..._args: unknown[]): void => undefined,
    };
    input = {
      on: (event: string, handler: (pointer?: unknown) => void, context?: unknown): void => {
        state.pointerHandlers.set(event, handler.bind(context));
      },
      off: (..._args: unknown[]): void => undefined,
      keyboard: {
        on: (event: string, handler: (event?: unknown) => void, context?: unknown): void => {
          state.keyHandlers.set(event, handler.bind(context));
        },
        off: (..._args: unknown[]): void => undefined,
        removeAllListeners: (): void => undefined,
      },
    };
    cameras = { main: new CameraStub() };
    events = { once: (..._args: unknown[]): void => undefined };
  }

  return {
    default: {
      Scene: SceneStub,
      Math: {
        Distance: {
          Between: (x1: number, y1: number, x2: number, y2: number): number =>
            Math.hypot(x2 - x1, y2 - y1),
        },
      },
    },
  };
});

import { GameShell } from "../../shell/GameShell";
import type { RoeState } from "./logic";
import { riseOfEmpiresGame } from "./index";
import type { RiseOfEmpiresScene } from "./scene";

function mount(): { shell: GameShell; scene: RiseOfEmpiresScene } {
  localStorage.clear();
  state.pointerHandlers.clear();
  state.keyHandlers.clear();
  const shell = new GameShell({
    title: riseOfEmpiresGame.meta.name,
    chips: riseOfEmpiresGame.meta.hud?.map((chip) => ({
      key: chip.key,
      label: chip.label,
      value: chip.initial,
    })),
    pad: riseOfEmpiresGame.meta.pad ?? null,
  });
  const game = riseOfEmpiresGame.create({ shell });
  const scene = game.scenes[0] as RiseOfEmpiresScene;
  scene.create();
  return { shell, scene };
}

function press(code: string): void {
  state.keyHandlers.get(code)?.();
}

interface SceneView {
  state: RoeState;
  px(col: number): number;
  py(row: number): number;
  buttons: { id: string; rect: { x: number; y: number; w: number; h: number } }[];
  slotRects: { x: number; y: number; w: number; h: number }[];
  showResult(): void;
  handlePad(control: string): void;
  marchTo(nodeId: string, frac: number): void;
}

function view(scene: RiseOfEmpiresScene): SceneView {
  return scene as unknown as SceneView;
}

let current: { shell: GameShell; scene: RiseOfEmpiresScene } | null = null;

afterEach(() => {
  current?.shell.destroy();
  current = null;
});

describe("rise-of-empires scene", () => {
  it("mounts, renders, updates and pauses without a renderer", () => {
    const mounted = mount();
    current = mounted;
    const { shell, scene } = mounted;
    expect(shell.isDialogOpen()).toBe(false);
    scene.update(0, 16);
    scene.setPaused(true);
    scene.update(16, 16);
    scene.setPaused(false);
    scene.update(32, 16);
    scene.restartLevel();
    expect(shell.isDialogOpen("result")).toBe(false);
  });

  it("handles keyboard shortcuts", () => {
    const mounted = mount();
    current = mounted;
    const { shell, scene } = mounted;
    press("keydown-H");
    expect(shell.isDialogOpen("help")).toBe(true);
    press("keydown-H");
    expect(shell.isDialogOpen("help")).toBe(false);
    press("keydown-C");
    expect(shell.isDialogOpen("cheats")).toBe(true);
    press("keydown-C");
    expect(shell.isDialogOpen("cheats")).toBe(false);
    press("keydown-I");
    press("keydown-UP");
    press("keydown-ENTER");
    press("keydown-E");
    for (let i = 0; i < 10; i += 1) scene.update(i * 100, 100);
    press("keydown-R");
    press("keydown-K");
    press("keydown-ONE");
    scene.update(0, 16);
  });

  it("opens a node dialog from the map", () => {
    const mounted = mount();
    current = mounted;
    const { shell, scene } = mounted;
    const v = view(scene);
    const node = v.state.map.nodes.find((n) => n.type === "farm");
    expect(node).toBeDefined();
    if (!node) return;
    const handler = state.pointerHandlers.get("pointerdown");
    handler?.({ x: v.px(node.col), y: v.py(node.row) });
    expect(shell.isDialogOpen("node")).toBe(true);
    v.marchTo(node.id, 0.5);
    expect(shell.isDialogOpen("node")).toBe(false);
    expect(v.state.players[0].marches).toHaveLength(1);
  });

  it("switches to the city view and opens a building slot", () => {
    const mounted = mount();
    current = mounted;
    const { shell, scene } = mounted;
    const v = view(scene);
    const cityButton = v.buttons.find((button) => button.id === "city");
    expect(cityButton).toBeDefined();
    if (!cityButton) return;
    const handler = state.pointerHandlers.get("pointerdown");
    handler?.({ x: cityButton.rect.x + cityButton.rect.w / 2, y: cityButton.rect.y + cityButton.rect.h / 2 });
    const slot = v.slotRects[4];
    expect(slot).toBeDefined();
    if (!slot) return;
    handler?.({ x: slot.x + slot.w / 2, y: slot.y + slot.h / 2 });
    expect(shell.isDialogOpen("city")).toBe(true);
    shell.hideDialog("city");
  });

  it("opens the troops dialog from the top bar", () => {
    const mounted = mount();
    current = mounted;
    const { shell, scene } = mounted;
    const handler = state.pointerHandlers.get("pointerdown");
    const v = view(scene);
    const troopsButton = v.buttons.find((button) => button.id === "troops");
    expect(troopsButton).toBeDefined();
    if (!troopsButton) return;
    handler?.({ x: troopsButton.rect.x + troopsButton.rect.w / 2, y: troopsButton.rect.y + troopsButton.rect.h / 2 });
    expect(shell.isDialogOpen("troops")).toBe(true);
    shell.hideDialog("troops");
  });

  it("ends the player turn from the pad", () => {
    const mounted = mount();
    current = mounted;
    const { scene } = mounted;
    view(scene).handlePad("end");
    expect(view(scene).state.current).toBe(1);
  });

  it("finishes a level and advances the campaign", () => {
    const mounted = mount();
    current = mounted;
    const { shell, scene } = mounted;
    const v = view(scene);
    v.state.winner = 0;
    v.state.reason = "Test victory.";
    v.showResult();
    expect(shell.isDialogOpen("result")).toBe(true);
    scene.nextLevel();
    expect(shell.isDialogOpen("result")).toBe(false);
  });
});
