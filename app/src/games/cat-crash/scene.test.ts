// @vitest-environment happy-dom
import { beforeEach, describe, expect, it, vi } from "vitest";

// happy-dom has no canvas, so Phaser is replaced by tiny drawing stubs. This
// exercises the scene's layout/render/input/dialog code paths without a renderer.
vi.mock("phaser", () => {
  class Stub {
    x = 0;
    y = 0;
    alpha = 1;
    add(): this {
      return this;
    }
    beginPath(): this {
      return this;
    }
    clear(): this {
      return this;
    }
    destroy(): this {
      return this;
    }
    fillCircle(): this {
      return this;
    }
    fillEllipse(): this {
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
    lineTo(): this {
      return this;
    }
    moveTo(): this {
      return this;
    }
    restore(): this {
      return this;
    }
    rotateCanvas(): this {
      return this;
    }
    save(): this {
      return this;
    }
    scaleCanvas(): this {
      return this;
    }
    setColor(): this {
      return this;
    }
    setOrigin(): this {
      return this;
    }
    setPosition(): this {
      return this;
    }
    setText(): this {
      return this;
    }
    strokeCircle(): this {
      return this;
    }
    strokeEllipse(): this {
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
    translateCanvas(): this {
      return this;
    }
  }

  class Vector2 {
    constructor(
      public x: number,
      public y: number,
    ) {}
  }

  class Scene {
    add = {
      graphics: () => new Stub(),
      text: () => new Stub(),
    };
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
    tweens = { add: () => undefined };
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
import { catCrashGame } from "./index";
import type { CatCrashScene } from "./scene";

function mount(): {
  shell: GameShell;
  scene: CatCrashScene;
  game: ReturnType<typeof catCrashGame.create>;
} {
  const shell = new GameShell({
    title: catCrashGame.meta.name,
    chips: catCrashGame.meta.hud?.map((chip) => ({
      key: chip.key,
      label: chip.label,
      value: chip.initial,
    })),
    pad: catCrashGame.meta.pad ?? null,
  });
  const game = catCrashGame.create({ shell });
  const scene = game.scenes[0] as CatCrashScene;
  scene.create();
  return { shell, scene, game };
}

describe("cat-crash scene", () => {
  beforeEach(() => localStorage.clear());

  it("mounts and ticks without a canvas", () => {
    const { shell, scene, game } = mount();
    for (let step = 0; step < 90; step += 1) scene.update(0, 16);
    expect(shell.root.querySelector('[data-shell-stage]')).not.toBeNull();
    game.pause?.(true);
    game.pause?.(false);
    game.restart?.();
    shell.destroy();
  });

  it("flies a launched cat and resolves the turn", () => {
    const { shell, scene } = mount();
    expect(scene.session.launch({ angle: 45, power: 0.9 }, "tabby")).toBe(true);
    for (let step = 0; step < 900; step += 1) scene.update(0, 16);
    expect(scene.session.cat).toBeNull();
    expect(["aim", "levelend", "over"]).toContain(scene.session.phase);
    shell.destroy();
  });

  it("opens the result dialog after a cheat clear", () => {
    const { shell, scene } = mount();
    scene.session.cheatClear();
    expect(shell.isDialogOpen("result")).toBe(true);
    scene.nextLevel();
    expect(scene.session.levelIndex).toBeGreaterThan(1);
    shell.destroy();
  });

  it("opens help and cheats dialogs from the game definition", () => {
    const { shell, game } = mount();
    game.help?.();
    expect(shell.isDialogOpen("help")).toBe(true);
    shell.hideDialog("help");
    game.cheats?.();
    expect(shell.isDialogOpen("cheats")).toBe(true);
    shell.destroy();
  });
});
