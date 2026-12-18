// @vitest-environment happy-dom
import { describe, expect, it, vi } from "vitest";

// happy-dom has no canvas, so Phaser is replaced by tiny drawing stubs. This
// exercises mount, layout, pad toggles, transport keys and dialog paths.
const state = vi.hoisted(() => ({
  keyHandlers: new Map<string, (event?: unknown) => void>(),
}));

vi.mock("phaser", () => {
  class CanvasTextureStub {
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
    setText(..._args: unknown[]): this {
      return this;
    }
    setColor(..._args: unknown[]): this {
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
    fillRect(..._args: unknown[]): this {
      return this;
    }
    destroy(): void {}
  }

  class RectangleStub extends NodeStub {
    input = null;
  }

  class SceneStub {
    add = {
      graphics: (..._args: unknown[]): NodeStub => new NodeStub(),
      text: (..._args: unknown[]): NodeStub => new NodeStub(),
      tileSprite: (..._args: unknown[]): NodeStub => new NodeStub(),
      rectangle: (..._args: unknown[]): RectangleStub => new RectangleStub(),
    };
    scale = {
      width: 960,
      height: 680,
      on: (..._args: unknown[]): void => undefined,
      off: (..._args: unknown[]): void => undefined,
    };
    input = {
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
    time = { delayedCall: (): { remove: () => void } => ({ remove: () => undefined }) };
    scene = { pause: (): void => undefined, resume: (): void => undefined };
  }

  return {
    default: {
      Scene: SceneStub,
      Scenes: { Events: { SHUTDOWN: "shutdown" } },
      Geom: { Rectangle: class {} },
    },
  };
});

import { GameShell } from "../../shell/GameShell";
import { beatMakerGame } from "./index";
import type { BeatMakerScene } from "./scene";

function mount(): { shell: GameShell; scene: BeatMakerScene } {
  const shell = new GameShell({
    title: beatMakerGame.meta.name,
    chips: beatMakerGame.meta.hud?.map((chip) => ({
      key: chip.key,
      label: chip.label,
      value: chip.initial,
    })),
    pad: beatMakerGame.meta.pad ?? null,
  });
  const game = beatMakerGame.create({ shell });
  const scene = game.scenes[0] as BeatMakerScene;
  scene.create();
  return { shell, scene };
}

function key(code: string, keyName = ""): void {
  state.keyHandlers.get("keydown")?.({
    code,
    key: keyName,
    target: null,
    ctrlKey: false,
    metaKey: false,
    altKey: false,
    preventDefault: () => undefined,
  });
}

describe("beat-maker scene", () => {
  it("mounts on the pixel kit and toggles pads without a canvas", () => {
    expect(beatMakerGame.meta.pixelArt).toBe(true);
    const { shell, scene } = mount();
    scene.update(0, 16);

    scene.beatSession.toggle(0, 0);
    scene.refreshOnline();
    expect(scene.beatSession.seq).toEqual([{ r: 0, s: 0 }]);

    scene.cheatFillNext();
    scene.cheatFillAll();
    scene.hint();
    scene.cheatTempo(10);
    expect(scene.cheatToggleSlow()).toBe(true);
    expect(scene.isSlow()).toBe(true);
    scene.cheatToggleSlow();

    scene.toggleMode();
    expect(scene.beatSession.campaignMode).toBe(false);
    scene.hint();
    scene.toggleMode();
    expect(scene.beatSession.campaignMode).toBe(true);

    scene.nextLevel();
    scene.prevLevel();
    scene.restartLevel();
    scene.newGame();
    scene.replayLevel();
    scene.setPaused(true);
    scene.setPaused(false);
    scene.update(16, 16);
    shell.destroy();
  });

  it("routes keyboard input through the scene handlers", () => {
    const { shell, scene } = mount();
    key("ArrowRight");
    key("ArrowDown");
    key("Space");
    expect(scene.beatSession.seq).toHaveLength(1);

    key("KeyL");
    scene.update(0, 600);
    key("KeyL");
    key("KeyK");
    key("KeyF");
    key("KeyF");
    key("KeyR");
    key("Digit3", "3");
    key("Minus", "-");
    key("Equal", "=");
    scene.update(0, 16);
    shell.destroy();
  });
});
