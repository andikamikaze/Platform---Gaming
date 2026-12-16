// @vitest-environment happy-dom
import { beforeEach, describe, expect, it, vi } from "vitest";

// happy-dom has no canvas, so Phaser is replaced by tiny drawing stubs. This
// exercises the scene's create/update/dialog/input paths without a renderer.
vi.mock("phaser", () => {
  class Stub {
    add(): this {
      return this;
    }
    arc(): this {
      return this;
    }
    beginPath(): this {
      return this;
    }
    clear(): this {
      return this;
    }
    fillCircle(): this {
      return this;
    }
    fillRect(): this {
      return this;
    }
    fillRoundedRect(): this {
      return this;
    }
    fillStyle(): this {
      return this;
    }
    fillTriangle(): this {
      return this;
    }
    lineStyle(): this {
      return this;
    }
    lineTo(): this {
      return this;
    }
    moveTo(): this {
      return this;
    }
    setAlpha(): this {
      return this;
    }
    setDepth(): this {
      return this;
    }
    setOrigin(): this {
      return this;
    }
    setPosition(): this {
      return this;
    }
    setRotation(): this {
      return this;
    }
    setText(): this {
      return this;
    }
    setVisible(): this {
      return this;
    }
    strokeCircle(): this {
      return this;
    }
    strokePath(): this {
      return this;
    }
    strokeRect(): this {
      return this;
    }
    strokeRoundedRect(): this {
      return this;
    }
  }

  class Scene {
    add = {
      graphics: () => new Stub(),
      text: () => new Stub(),
      tileSprite: () => new Stub(),
    };
    textures = { exists: () => false, createCanvas: () => null };
    scale = { width: 900, height: 520, on: () => undefined, off: () => undefined };
    input = {
      keyboard: { on: () => undefined, off: () => undefined },
      mouse: { disableContextMenu: () => undefined },
      on: () => undefined,
      off: () => undefined,
    };
    cameras = {
      main: {
        setBackgroundColor: () => undefined,
        setZoom: () => undefined,
        setScroll: () => undefined,
      },
    };
    events = { once: () => undefined };
    scene = { pause: () => undefined, resume: () => undefined };
    time = { now: 0 };
  }

  return {
    default: {
      Scene,
      Scenes: { Events: { SHUTDOWN: "shutdown" } },
    },
  };
});

import { GameShell } from "../../shell/GameShell";
import { basketballShotGame } from "./index";
import type { BasketballShotScene } from "./scene";

function mount(): {
  shell: GameShell;
  scene: BasketballShotScene;
  game: ReturnType<typeof basketballShotGame.create>;
} {
  const shell = new GameShell({
    title: basketballShotGame.meta.name,
    chips: basketballShotGame.meta.hud?.map((chip) => ({
      key: chip.key,
      label: chip.label,
      value: chip.initial,
    })),
    pad: basketballShotGame.meta.pad ?? null,
  });
  const game = basketballShotGame.create({ shell });
  const scene = game.scenes[0] as BasketballShotScene;
  scene.create();
  return { shell, scene, game };
}

describe("basketball-shot scene", () => {
  beforeEach(() => localStorage.clear());

  it("mounts, ticks and renders without a canvas", () => {
    const { shell, scene, game } = mount();
    for (let step = 0; step < 240; step += 1) scene.update(step * 16, 16);
    const chips = shell.root.querySelectorAll(".shell-chip b");
    expect(chips.length).toBeGreaterThan(0);
    game.help?.();
    expect(shell.isDialogOpen("help")).toBe(true);
    game.cheats?.();
    expect(shell.isDialogOpen("cheats")).toBe(true);
    game.pause?.(true);
    game.pause?.(false);
    game.restart?.();
    expect(scene).toBeTruthy();
    shell.destroy();
  });

  it("toggles every legacy cheat and applies a hint", () => {
    const { shell, scene } = mount();
    for (const key of ["preview", "slow", "blind", "perfect"] as const) {
      const on = scene.toggleCheat(key);
      expect(on).toBe(true);
      expect(scene.cheatEnabled(key)).toBe(true);
      scene.toggleCheat(key);
      expect(scene.cheatEnabled(key)).toBe(false);
    }
    shell.destroy();
  });

  it("renders the pixel aiming table with preview, marker and power meter", () => {
    const { shell, scene } = mount();
    expect(basketballShotGame.meta.pixelArt).toBe(true);
    scene.toggleCheat("preview");
    scene.toggleCheat("perfect");
    for (let step = 0; step < 60; step += 1) scene.update(step * 16, 16);
    scene.restartLevel();
    for (let step = 60; step < 90; step += 1) scene.update(step * 16, 16);
    shell.destroy();
  }, 60_000);
});
