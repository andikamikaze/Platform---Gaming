// @vitest-environment happy-dom
import { describe, expect, it, vi } from "vitest";

// happy-dom has no canvas, so Phaser is replaced by tiny drawing stubs. This
// exercises the scene's layout/render code paths without booting the renderer.
vi.mock("phaser", () => {
  class Stub {
    setDepth(): this {
      return this;
    }
    setOrigin(): this {
      return this;
    }
    setAlpha(): this {
      return this;
    }
    setColor(): this {
      return this;
    }
    setVisible(): this {
      return this;
    }
    setInteractive(): this {
      return this;
    }
    setPosition(): this {
      return this;
    }
    setWordWrapWidth(): this {
      return this;
    }
    setText(): this {
      return this;
    }
    setSize(): this {
      return this;
    }
    on(): this {
      return this;
    }
    add(): this {
      return this;
    }
    removeAll(): this {
      return this;
    }
    clear(): void {}
    fillStyle(): this {
      return this;
    }
    lineStyle(): this {
      return this;
    }
    fillRect(): this {
      return this;
    }
  }

  class Scene {
    add = {
      graphics: () => new Stub(),
      container: () => new Stub(),
      text: () => new Stub(),
      zone: () => new Stub(),
      tileSprite: () => new Stub(),
    };
    textures = {
      exists: () => false,
      createCanvas: () => ({
        context: { fillStyle: "", fillRect: () => undefined },
        refresh: () => undefined,
      }),
    };
    scale = { width: 800, height: 600, on: () => undefined, off: () => undefined };
    input = { keyboard: { on: () => undefined, off: () => undefined } };
    cameras = { main: { setBackgroundColor: () => undefined } };
    events = { once: () => undefined };
    tweens = { add: () => undefined };
    time = { delayedCall: () => ({ remove: () => undefined }) };
    scene = { pause: () => undefined, resume: () => undefined };
  }

  return {
    default: {
      Scene,
      Scenes: { Events: { SHUTDOWN: "shutdown" } },
      Math: { Clamp: (value: number, min: number, max: number) => Math.max(min, Math.min(max, value)) },
    },
  };
});

import { GameShell } from "../../shell/GameShell";
import { unoGame } from "./index";
import type { UnoScene } from "./scene";

describe("uno scene rendering", () => {
  it("creates, lays out, updates and pauses without a canvas", () => {
    expect(unoGame.meta.pixelArt).toBe(true);
    const shell = new GameShell({
      title: unoGame.meta.name,
      chips: unoGame.meta.hud?.map((chip) => ({ key: chip.key, label: chip.label, value: chip.initial })),
      pad: unoGame.meta.pad ?? null,
    });
    const game = unoGame.create({ shell });
    const scene = game.scenes[0] as UnoScene | undefined;
    expect(scene).toBeDefined();
    if (!scene) return;

    scene.create();
    scene.update();
    game.pause?.(true);
    game.pause?.(false);
    game.restart?.();
    game.destroy();
    shell.destroy();
  });

  it("renders the wild picker, hint, reveal and win paths without a canvas", () => {
    const shell = new GameShell({
      title: unoGame.meta.name,
      chips: unoGame.meta.hud?.map((chip) => ({ key: chip.key, label: chip.label, value: chip.initial })),
      pad: unoGame.meta.pad ?? null,
    });
    const game = unoGame.create({ shell });
    const scene = game.scenes[0] as UnoScene | undefined;
    expect(scene).toBeDefined();
    if (!scene) return;

    scene.create();
    // The seeded deal picks a starter; force the human seat so the picker
    // path runs regardless of who starts.
    scene.session.state.turn = scene.session.mySeat;
    scene.addWildCheat();

    // Keyboard path: walk to the wild appended at the end of the hand, open
    // the colour picker, cancel it, reopen it and pick red with 1. handleKey
    // is the same listener Phaser binds; the stub keyboard does not dispatch.
    const key = (code: string): void =>
      (scene as unknown as { handleKey: (event: KeyboardEvent) => void }).handleKey({
        code,
        ctrlKey: false,
        metaKey: false,
        altKey: false,
        target: null,
        preventDefault: () => undefined,
      } as unknown as KeyboardEvent);
    for (let step = 0; step < scene.session.hand.length - 1; step += 1) key("ArrowRight");
    key("Enter");
    key("Escape");
    key("Enter");
    key("Digit1");
    expect(scene.session.hand.length).toBe(7);

    scene.toggleRevealCheat();
    scene.winCheat();
    game.destroy();
    shell.destroy();
  });
});
