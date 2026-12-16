// @vitest-environment happy-dom
import { describe, expect, it, vi } from "vitest";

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
    strokeRect(..._args: unknown[]): this {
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

  class TileSpriteStub {
    setOrigin(..._args: unknown[]): this {
      return this;
    }
    setDepth(..._args: unknown[]): this {
      return this;
    }
    setSize(..._args: unknown[]): this {
      return this;
    }
  }

  class SceneStub {
    private readonly made = new Set<string>();
    add = {
      graphics: (..._args: unknown[]): NodeStub => new NodeStub(),
      text: (..._args: unknown[]): NodeStub => new NodeStub(),
      tileSprite: (..._args: unknown[]): TileSpriteStub => new TileSpriteStub(),
    };
    textures = {
      exists: (key: string): boolean => this.made.has(key),
      createCanvas: (
        key: string,
      ): { context: { fillStyle: string; fillRect: () => void }; refresh: () => void } => {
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
import type { PolyState } from "./logic";
import { checkObjective } from "./logic";
import { polyTribesGame } from "./index";
import type { PolyTribesScene } from "./scene";

function mount(): { shell: GameShell; scene: PolyTribesScene } {
  localStorage.clear();
  const shell = new GameShell({
    title: polyTribesGame.meta.name,
    chips: polyTribesGame.meta.hud?.map((chip) => ({
      key: chip.key,
      label: chip.label,
      value: chip.initial,
    })),
    pad: polyTribesGame.meta.pad ?? null,
  });
  const game = polyTribesGame.create({ shell });
  const scene = game.scenes[0] as PolyTribesScene;
  scene.create();
  return { shell, scene };
}

function press(key: string): void {
  state.keyHandlers.get("keydown")?.({ key });
}

function tap(x: number, y: number): void {
  state.pointerHandlers.get("pointerdown")?.({ x, y });
  state.pointerHandlers.get("pointerup")?.({ x, y });
}

function view(scene: PolyTribesScene): {
  state: PolyState;
  centerOf(x: number, y: number): { x: number; y: number };
  showResult(): void;
} {
  return scene as unknown as {
    state: PolyState;
    centerOf(x: number, y: number): { x: number; y: number };
    showResult(): void;
  };
}

describe("poly-tribes scene", () => {
  it("mounts, renders, updates and pauses without a renderer", () => {
    const { shell, scene } = mount();
    expect(shell.isDialogOpen("levels")).toBe(true);
    shell.hideDialog("levels");
    scene.update(0, 16);
    scene.setPaused(true);
    scene.update(16, 16);
    scene.setPaused(false);
    scene.update(32, 16);
    scene.restartLevel();
    expect(shell.isDialogOpen("result")).toBe(false);
    shell.destroy();
  });

  it("handles keyboard shortcuts", () => {
    const { shell, scene } = mount();
    shell.hideDialog("levels");
    press("h");
    expect(shell.isDialogOpen("help")).toBe(true);
    press("h");
    expect(shell.isDialogOpen("help")).toBe(false);
    press("c");
    expect(shell.isDialogOpen("cheats")).toBe(true);
    press("c");
    expect(shell.isDialogOpen("cheats")).toBe(false);
    press("n");
    press("i");
    press("ArrowUp");
    press("Enter");
    press("e");
    press("r");
    scene.update(0, 16);
    shell.destroy();
  });

  it("handles pointer input and opens the city dialog from the capital", () => {
    const { shell, scene } = mount();
    shell.hideDialog("levels");
    const data = view(scene);
    const capital = data.state.cities.find((city) => city.cap && city.owner === 0);
    expect(capital).toBeDefined();
    if (!capital) return;
    const point = data.centerOf(capital.x, capital.y);
    tap(point.x, point.y); // select the garrison
    tap(point.x, point.y); // second tap: city management
    expect(shell.isDialogOpen("city")).toBe(true);
    shell.hideDialog("city");
    tap(2, 2); // outside any tile clears the selection
    scene.update(0, 16);
    shell.destroy();
  });

  it("finishes a level and advances the campaign", () => {
    const { shell, scene } = mount();
    shell.hideDialog("levels");
    const data = view(scene);
    const enemyCap = data.state.cities.find((city) => city.cap && city.owner === 1);
    expect(enemyCap).toBeDefined();
    if (!enemyCap) return;
    enemyCap.owner = 0;
    checkObjective(data.state);
    data.showResult();
    expect(shell.isDialogOpen("result")).toBe(true);
    scene.nextLevel();
    expect(shell.isDialogOpen("result")).toBe(false);
    shell.destroy();
  });

  it("cycles zoom and runs a bot turn from the update loop", () => {
    const { shell, scene } = mount();
    shell.hideDialog("levels");
    press("+");
    press("-");
    const data = view(scene);
    data.state.active = 1;
    for (let i = 0; i < 10; i += 1) scene.update(i * 100, 100);
    expect(data.state.phase === "playing" || data.state.phase === "over").toBe(true);
    shell.destroy();
  });

  it("lays out the compact 360px view without overflow", () => {
    const { shell, scene } = mount();
    shell.hideDialog("levels");
    const scale = (scene as unknown as { scale: { width: number; height: number } }).scale;
    scale.width = 360;
    scale.height = 443;
    scene.restartLevel();
    const data = scene as unknown as {
      cellSize: number;
      boardW: number;
      boardH: number;
      viewW: number;
      viewH: number;
      viewX: number;
      viewY: number;
      panX: number;
      panY: number;
      resY(): number;
      infoY(): number;
    };
    expect(data.cellSize).toBeGreaterThanOrEqual(8);
    expect(data.boardW).toBeLessThanOrEqual(data.viewW);
    expect(data.boardH).toBeLessThanOrEqual(data.viewH);
    expect(data.panX).toBeGreaterThanOrEqual(data.viewX);
    expect(data.panY).toBeGreaterThanOrEqual(data.viewY);
    // Toolbar and info panel stay above the shared touch-pad reserve.
    expect(data.resY() + 22).toBeLessThanOrEqual(data.infoY());
    expect(data.infoY() + 34).toBeLessThanOrEqual(443 - 108);
    shell.destroy();
  });
});
