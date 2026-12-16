// @vitest-environment happy-dom
import { beforeEach, describe, expect, it, vi } from "vitest";

// happy-dom has no canvas, so Phaser is replaced by tiny drawing stubs. This
// exercises the scene's mount, layout, render and keyboard paths without a
// renderer.
const state = vi.hoisted(() => ({
  keyHandlers: new Map<string, (event?: unknown) => void>(),
}));

vi.mock("phaser", () => {
  class NodeStub {
    setDepth(): this {
      return this;
    }
    setOrigin(): this {
      return this;
    }
    setVisible(): this {
      return this;
    }
    setPosition(): this {
      return this;
    }
    setSize(): this {
      return this;
    }
    setScale(): this {
      return this;
    }
    setText(): this {
      return this;
    }
    setColor(): this {
      return this;
    }
    setAlpha(): this {
      return this;
    }
    setFontSize(): this {
      return this;
    }
    setWordWrapWidth(): this {
      return this;
    }
    setInteractive(): this {
      return this;
    }
    on(): this {
      return this;
    }
    clear(): this {
      return this;
    }
    fillStyle(): this {
      return this;
    }
    fillRect(): this {
      return this;
    }
    destroy(): void {}
  }

  class SceneStub {
    add = {
      graphics: (): NodeStub => new NodeStub(),
      text: (): NodeStub => new NodeStub(),
      rectangle: (): NodeStub => new NodeStub(),
      container: (): NodeStub => new NodeStub(),
      tileSprite: (): NodeStub => new NodeStub(),
    };
    tweens = {
      add: (): { stop: () => void } => ({ stop: (): void => undefined }),
      killTweensOf: (): void => undefined,
    };
    time = { now: 0, delayedCall: (): { remove: () => void } => ({ remove: (): void => undefined }) };
    scale = {
      width: 960,
      height: 600,
      on: (): void => undefined,
      off: (): void => undefined,
    };
    input = {
      mouse: { disableContextMenu: (): void => undefined },
      keyboard: {
        on: (event: string, handler: (event?: unknown) => void, context?: unknown): void => {
          state.keyHandlers.set(event, handler.bind(context));
        },
        off: (): void => undefined,
      },
    };
    cameras = { main: { setBackgroundColor: (): void => undefined } };
    events = { once: (): void => undefined };
    textures = { exists: (): boolean => true };
    scene = { pause: (): void => undefined, resume: (): void => undefined };

    constructor(_key?: string) {}
  }

  return {
    default: {
      Scene: SceneStub,
      Scenes: { Events: { SHUTDOWN: "shutdown" } },
    },
  };
});

import { GameShell } from "../../shell/GameShell";
import { dontBlinkGame } from "./index";
import type { DontBlinkScene } from "./scene";

function mount(): { shell: GameShell; scene: DontBlinkScene } {
  const shell = new GameShell({
    title: dontBlinkGame.meta.name,
    chips: dontBlinkGame.meta.hud?.map((chip) => ({
      key: chip.key,
      label: chip.label,
      value: chip.initial,
    })),
    pad: dontBlinkGame.meta.pad ?? null,
  });
  const game = dontBlinkGame.create({ shell });
  const scene = game.scenes[0] as DontBlinkScene;
  scene.create();
  return { shell, scene };
}

function key(code: string): void {
  state.keyHandlers.get("keydown")?.({
    code,
    key: "",
    target: null,
    ctrlKey: false,
    metaKey: false,
    altKey: false,
    preventDefault: (): void => undefined,
  });
}

describe("dont-blink scene", () => {
  beforeEach(() => localStorage.clear());

  it("mounts the OS 9x window and ticks without a canvas", () => {
    const { shell, scene } = mount();
    expect(dontBlinkGame.meta.pixelArt).toBe(true);
    scene.update(0);
    scene.update(16);
    scene.restart();
    scene.setPaused(true);
    scene.setPaused(false);
    scene.update(32);
    expect(shell.root.querySelector("[data-shell-stage]")).not.toBeNull();
    shell.destroy();
  });

  it("toggles cheats and opens help / cheats from the keyboard", () => {
    const { shell, scene } = mount();
    scene.toggleCheat("reveal");
    expect(scene.isCheatOn("reveal")).toBe(true);
    scene.toggleCheat("reveal");
    expect(scene.isCheatOn("reveal")).toBe(false);
    scene.hint();

    key("KeyH");
    expect(shell.isDialogOpen("help")).toBe(true);
    shell.hideDialog("help");
    key("KeyC");
    expect(shell.isDialogOpen("cheats")).toBe(true);
    shell.hideDialog("cheats");
    key("KeyR");
    expect(shell.isDialogOpen()).toBe(false);
    shell.destroy();
  });
});
