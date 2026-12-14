// @vitest-environment happy-dom
import { describe, expect, it, vi } from "vitest";

// happy-dom has no canvas, so Phaser is replaced by tiny drawing stubs. This
// exercises layout/render/input code paths without a renderer.
const state = vi.hoisted(() => ({
  pointerHandlers: new Map<string, (pointer?: unknown) => void>(),
  keyHandlers: new Map<string, (event?: unknown) => void>(),
}));

vi.mock("phaser", () => {
  class CanvasTextureStub {
    key = "paper-io-grid";
    context = {
      fillStyle: "#000000",
      fillRect: (..._args: unknown[]): void => undefined,
    };
    setFilter(..._args: unknown[]): this {
      return this;
    }
    getContext(): unknown {
      return this.context;
    }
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
    setDisplaySize(..._args: unknown[]): this {
      return this;
    }
    setStrokeStyle(..._args: unknown[]): this {
      return this;
    }
    setText(..._args: unknown[]): this {
      return this;
    }
    setFontSize(..._args: unknown[]): this {
      return this;
    }
    setAlpha(..._args: unknown[]): this {
      return this;
    }
    setInteractive(..._args: unknown[]): this {
      return this;
    }
    on(..._args: unknown[]): this {
      return this;
    }
    clear(): this {
      return this;
    }
    fillStyle(..._args: unknown[]): this {
      return this;
    }
    lineStyle(..._args: unknown[]): this {
      return this;
    }
    fillRect(..._args: unknown[]): this {
      return this;
    }
    fillCircle(..._args: unknown[]): this {
      return this;
    }
    fillRoundedRect(..._args: unknown[]): this {
      return this;
    }
    strokeRoundedRect(..._args: unknown[]): this {
      return this;
    }
    destroy(): void {}
  }

  class SceneStub {
    add = {
      rectangle: (..._args: unknown[]): NodeStub => new NodeStub(),
      image: (..._args: unknown[]): NodeStub => new NodeStub(),
      tileSprite: (..._args: unknown[]): NodeStub => new NodeStub(),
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
      },
    };
    cameras = { main: { setBackgroundColor: (..._args: unknown[]): void => undefined } };
    events = { once: (..._args: unknown[]): void => undefined };
    textures = {
      exists: (): boolean => true,
      get: (): CanvasTextureStub => texture,
      createCanvas: (..._args: unknown[]): CanvasTextureStub => texture,
    };
    tweens = { add: (): { stop: () => void } => ({ stop: () => undefined }) };
    time = {
      delayedCall: (_delay: number, callback: () => void): { remove: () => void } => {
        callback();
        return { remove: () => undefined };
      },
    };
    scene = { pause: (): void => undefined, resume: (): void => undefined };
  }

  return {
    default: {
      Scene: SceneStub,
      Scenes: { Events: { SHUTDOWN: "shutdown" } },
      Textures: { CanvasTexture: CanvasTextureStub, FilterMode: { NEAREST: 0 } },
    },
  };
});

import { GameShell } from "../../shell/GameShell";
import { paperIoGame } from "./index";
import type { PaperIoScene } from "./scene";

function mount(): { shell: GameShell; scene: PaperIoScene } {
  const shell = new GameShell({
    title: paperIoGame.meta.name,
    chips: paperIoGame.meta.hud?.map((chip) => ({
      key: chip.key,
      label: chip.label,
      value: chip.initial,
    })),
    pad: paperIoGame.meta.pad ?? null,
  });
  const game = paperIoGame.create({ shell });
  const scene = game.scenes[0] as PaperIoScene;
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

describe("paper-io scene", () => {
  it("mounts, updates and handles keyboard and pointer input", () => {
    const { shell, scene } = mount();
    scene.update(0, 16);
    key("ArrowDown");
    scene.update(16, 16);
    key("KeyI");
    key("KeyR");
    state.pointerHandlers.get("pointerdown")?.({ x: 120, y: 120, id: 1 });
    state.pointerHandlers.get("pointerup")?.({ x: 200, y: 120, id: 1 });
    state.pointerHandlers.get("pointerdown")?.({ x: 200, y: 200, id: 2 });
    state.pointerHandlers.get("pointerup")?.({ x: 200, y: 260, id: 2 });
    scene.update(32, 16);
    scene.setPaused(true);
    scene.update(48, 16);
    scene.setPaused(false);
    scene.hint();
    expect(scene.levelIndex).toBe(1);
    shell.destroy();
  });

  it("opens the shared help and cheats dialogs", () => {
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

  it("finishes a level through the cheat actions without unlocking", () => {
    const { shell, scene } = mount();
    scene.cheatAction("clear");
    expect(shell.isDialogOpen("result")).toBe(true);
    scene.nextLevel();
    expect(shell.isDialogOpen("result")).toBe(false);
    expect(scene.levelIndex).toBe(1);
    shell.destroy();
  });

  it("steers from the shared touch pad", () => {
    const { shell, scene } = mount();
    const left = shell.root.querySelector<HTMLButtonElement>('[data-control="left"]');
    const down = shell.root.querySelector<HTMLButtonElement>('[data-control="down"]');
    left?.dispatchEvent(new Event("pointerdown", { bubbles: true }));
    scene.update(0, 16);
    down?.dispatchEvent(new Event("pointerdown", { bubbles: true }));
    scene.update(16, 16);
    expect(scene.levelIndex).toBe(1);
    shell.destroy();
  });

  it("renders the cheat dialog actions without a renderer", () => {
    const { shell } = mount();
    const game = paperIoGame.create({ shell });
    game.help?.();
    expect(shell.isDialogOpen("help")).toBe(true);
    shell.hideDialog("help");
    game.cheats?.();
    expect(shell.isDialogOpen("cheats")).toBe(true);
    const slow = Array.from(
      shell.root.querySelectorAll<HTMLButtonElement>(
        '[data-cheat-key="toggles/slow"] .cheat-toggle-option',
      ),
    ).find((button) => button.textContent === "On");
    slow?.click();
    expect(shell.isDialogOpen("cheats")).toBe(true);
    expect(
      shell.root
        .querySelector('[data-cheat-key="toggles/slow"] .cheat-toggle-option[aria-pressed="true"]')
        ?.textContent,
    ).toBe("On");
    shell.destroy();
  });
});
