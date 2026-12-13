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
    fillRoundedRect(): this {
      return this;
    }
    strokeRoundedRect(): this {
      return this;
    }
    fillEllipse(): this {
      return this;
    }
    fillCircle(): this {
      return this;
    }
    strokeCircle(): this {
      return this;
    }
  }

  class Scene {
    add = {
      graphics: () => new Stub(),
      container: () => new Stub(),
      text: () => new Stub(),
      zone: () => new Stub(),
    };
    scale = { width: 800, height: 600, on: () => undefined, off: () => undefined };
    input = { keyboard: { on: () => undefined, off: () => undefined } };
    cameras = { main: { setBackgroundColor: () => undefined } };
    events = { once: () => undefined };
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
});
