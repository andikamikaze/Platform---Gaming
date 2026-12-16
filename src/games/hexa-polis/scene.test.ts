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
import type { HexaState } from "./logic";
import { checkEnd } from "./logic";
import { hexaPolisGame } from "./index";
import type { HexaPolisScene } from "./scene";

function mount(): { shell: GameShell; scene: HexaPolisScene } {
  localStorage.clear();
  const shell = new GameShell({
    title: hexaPolisGame.meta.name,
    chips: hexaPolisGame.meta.hud?.map((chip) => ({
      key: chip.key,
      label: chip.label,
      value: chip.initial,
    })),
    pad: hexaPolisGame.meta.pad ?? null,
  });
  const game = hexaPolisGame.create({ shell });
  const scene = game.scenes[0] as HexaPolisScene;
  scene.create();
  return { shell, scene };
}

function press(code: string): void {
  state.keyHandlers.get(code)?.();
}

function privateScene(scene: HexaPolisScene): {
  state: HexaState;
  centerOf(q: number, r: number): { x: number; y: number };
  showResult(): void;
} {
  return scene as unknown as {
    state: HexaState;
    centerOf(q: number, r: number): { x: number; y: number };
    showResult(): void;
  };
}

describe("hexa-polis scene", () => {
  it("mounts, renders, updates and pauses without a renderer", () => {
    const { shell, scene } = mount();
    expect(shell.isDialogOpen("faction")).toBe(true);
    shell.hideDialog("faction");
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
    shell.hideDialog("faction");
    press("keydown-H");
    expect(shell.isDialogOpen("help")).toBe(true);
    press("keydown-H");
    expect(shell.isDialogOpen("help")).toBe(false);
    press("keydown-C");
    expect(shell.isDialogOpen("cheats")).toBe(true);
    press("keydown-C");
    expect(shell.isDialogOpen("cheats")).toBe(false);
    press("keydown-N");
    press("keydown-I");
    press("keydown-UP");
    press("keydown-ENTER");
    press("keydown-E");
    press("keydown-R");
    scene.update(0, 16);
    shell.destroy();
  });

  it("handles pointer input on the map", () => {
    const { shell, scene } = mount();
    shell.hideDialog("faction");
    const handler = state.pointerHandlers.get("pointerdown");
    handler?.({ x: 480, y: 300 });
    handler?.({ x: 2, y: 2 });
    scene.update(0, 16);
    shell.destroy();
  });

  it("opens the city dialog from the capital and trains a unit", () => {
    const { shell, scene } = mount();
    shell.hideDialog("faction");
    const view = privateScene(scene);
    const me = view.state.connToSlot[0];
    const capital = view.state.cities.find((city) => city.cap === me);
    expect(capital).toBeDefined();
    if (!capital) return;
    const point = view.centerOf(capital.q, capital.r);
    const handler = state.pointerHandlers.get("pointerdown");
    handler?.(point); // select the garrison
    handler?.(point); // second tap: city management
    expect(shell.isDialogOpen("city")).toBe(true);
    shell.destroy();
  });

  it("finishes a level and advances the campaign", () => {
    const { shell, scene } = mount();
    shell.hideDialog("faction");
    const view = privateScene(scene);
    const me = view.state.connToSlot[0];
    const enemyCap = view.state.cities.find((city) => city.cap === 1 - me);
    expect(enemyCap).toBeDefined();
    if (!enemyCap) return;
    enemyCap.owner = me;
    checkEnd(view.state);
    view.showResult();
    expect(shell.isDialogOpen("result")).toBe(true);
    scene.nextLevel();
    expect(shell.isDialogOpen("result")).toBe(false);
    shell.destroy();
  });

  it("lays out the compact 360px view above the touch-pad reserve", () => {
    const { shell, scene } = mount();
    shell.hideDialog("faction");
    const scale = (scene as unknown as { scale: { width: number; height: number } }).scale;
    scale.width = 360;
    scale.height = 443;
    scene.restartLevel();
    const view = scene as unknown as {
      hexSize: number;
      resY(): number;
      infoY(): number;
    };
    expect(view.hexSize).toBeGreaterThanOrEqual(8);
    // Resource strip sits below the board, info panel below it, pad reserve last.
    expect(view.resY()).toBeGreaterThanOrEqual(64 + 80);
    expect(view.infoY() + 50).toBeLessThanOrEqual(443 - 96);
    shell.destroy();
  });
});
