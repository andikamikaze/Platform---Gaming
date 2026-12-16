// @vitest-environment happy-dom
import { beforeEach, describe, expect, it, vi } from "vitest";

// happy-dom has no canvas, so Phaser is replaced by tiny drawing stubs. This
// exercises the scene's layout/render/dialog code paths without a renderer.
vi.mock("phaser", () => {
  class Stub {
    add(): this {
      return this;
    }
    clear(): this {
      return this;
    }
    fillCircle(): this {
      return this;
    }
    fillPoints(): this {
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
    lineBetween(): this {
      return this;
    }
    lineStyle(): this {
      return this;
    }
    removeAll(): this {
      return this;
    }
    setOrigin(): this {
      return this;
    }
    setPosition(): this {
      return this;
    }
    setScale(): this {
      return this;
    }
    setSize(): this {
      return this;
    }
    setText(): this {
      return this;
    }
    strokeCircle(): this {
      return this;
    }
    strokePoints(): this {
      return this;
    }
    strokeRoundedRect(): this {
      return this;
    }
  }

  class Vector2 {
    x: number;
    y: number;
    constructor(x: number, y: number) {
      this.x = x;
      this.y = y;
    }
  }

  class Scene {
    add = {
      container: () => new Stub(),
      graphics: () => new Stub(),
      text: () => new Stub(),
      tileSprite: () => new Stub(),
    };
    textures = { exists: () => true };
    scale = { width: 800, height: 600, on: () => undefined, off: () => undefined };
    input = {
      keyboard: { on: () => undefined, off: () => undefined },
      mouse: { disableContextMenu: () => undefined },
      on: () => undefined,
      off: () => undefined,
    };
    cameras = { main: { setBackgroundColor: () => undefined } };
    events = { once: () => undefined };
    scene = { pause: () => undefined, resume: () => undefined };
  }

  return {
    default: {
      Scene,
      Math: { Vector2 },
      Scenes: { Events: { SHUTDOWN: "shutdown" } },
    },
  };
});

import { GameShell } from "../../shell/GameShell";
import { golfMiniGame } from "./index";
import type { GolfMiniScene } from "./scene";

function mount(): {
  shell: GameShell;
  scene: GolfMiniScene;
  game: ReturnType<typeof golfMiniGame.create>;
} {
  const shell = new GameShell({
    title: golfMiniGame.meta.name,
    chips: golfMiniGame.meta.hud?.map((chip) => ({
      key: chip.key,
      label: chip.label,
      value: chip.initial,
    })),
    pad: golfMiniGame.meta.pad ?? null,
  });
  const game = golfMiniGame.create({ shell });
  const scene = game.scenes[0] as GolfMiniScene;
  scene.create();
  return { shell, scene, game };
}

describe("golf scene", () => {
  beforeEach(() => localStorage.clear());

  it("mounts, opens help once and ticks without a canvas", () => {
    const { shell, scene, game } = mount();
    expect(shell.isDialogOpen("help")).toBe(true);
    shell.hideDialog("help");
    for (let step = 0; step < 90; step += 1) scene.update(0, 16);
    expect(shell.root.querySelector('[data-shell-stage]')).not.toBeNull();
    game.pause?.(true);
    game.pause?.(false);
    game.restart?.();
    shell.destroy();
  });

  it("opens the result dialog after sinking the ball", () => {
    const { shell, scene } = mount();
    shell.hideDialog("help");
    scene.cheatSink();
    expect(shell.isDialogOpen("result")).toBe(true);
    shell.destroy();
  });

  it("hints, toggles cheats and navigates levels", () => {
    const { shell, scene } = mount();
    shell.hideDialog("help");
    scene.useHint();
    expect(scene.cheats.noCap).toBe(false);
    scene.toggleCheat("noCap");
    expect(scene.cheats.noCap).toBe(true);
    scene.restartLevel();
    scene.cheatSkip();
    scene.update(0, 16);
    expect(shell.isDialogOpen("result")).toBe(false);
    shell.destroy();
  });
});
