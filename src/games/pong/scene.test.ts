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
    fillRect(): this {
      return this;
    }
    fillRoundedRect(): this {
      return this;
    }
    fillStyle(): this {
      return this;
    }
    lineBetween(): this {
      return this;
    }
    lineStyle(): this {
      return this;
    }
    setAlpha(): this {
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
    setScale(): this {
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
    strokeRoundedRect(): this {
      return this;
    }
  }

  class Scene {
    add = {
      container: () => new Stub(),
      graphics: () => new Stub(),
      text: () => new Stub(),
    };
    scale = { width: 960, height: 540, on: () => undefined, off: () => undefined };
    input = {
      keyboard: { on: () => undefined, off: () => undefined },
      on: () => undefined,
      off: () => undefined,
    };
    cameras = { main: { setBackgroundColor: () => undefined } };
    events = { once: () => undefined };
    scene = { pause: () => undefined, resume: () => undefined };
    tweens = { add: () => ({ stop: () => undefined }) };
    sys = { isActive: () => true };
  }

  return {
    default: {
      Scene,
      Scenes: { Events: { SHUTDOWN: "shutdown" } },
    },
  };
});

import { GameShell } from "../../shell/GameShell";
import { pongGame } from "./index";
import type { PongScene } from "./scene";

function mount(): {
  shell: GameShell;
  scene: PongScene;
  game: ReturnType<typeof pongGame.create>;
} {
  const shell = new GameShell({
    title: pongGame.meta.name,
    chips: pongGame.meta.hud?.map((chip) => ({
      key: chip.key,
      label: chip.label,
      value: chip.initial,
    })),
    pad: pongGame.meta.pad ?? null,
  });
  const game = pongGame.create({ shell });
  const scene = game.scenes[0] as PongScene;
  scene.create();
  return { shell, scene, game };
}

describe("pong scene", () => {
  beforeEach(() => localStorage.clear());

  it("mounts, ticks and renders without a canvas", () => {
    const { shell, scene, game } = mount();
    for (let step = 0; step < 150; step += 1) scene.update(0, 16);
    const chips = shell.root.querySelectorAll(".shell-chip b");
    expect(chips.length).toBeGreaterThan(0);
    game.help?.();
    expect(shell.isDialogOpen("help")).toBe(true);
    game.cheats?.();
    expect(shell.isDialogOpen("cheats")).toBe(true);
    shell.hideDialog("cheats");
    game.pause?.(true);
    game.pause?.(false);
    game.restart?.();
    expect(scene.session.state.phase).toBe("serve");
    shell.destroy();
  });

  it("opens the result dialog after a cheat win", () => {
    const { shell, scene } = mount();
    scene.cheatWin();
    expect(scene.session.state.phase).toBe("over");
    expect(shell.isDialogOpen("result")).toBe(true);
    shell.destroy();
  });

  it("hints, toggles cheats and navigates levels", () => {
    const { shell, scene } = mount();
    scene.hint();
    expect(scene.session.hintOn).toBe(true);
    expect(scene.toggleCheat("autopilot")).toBe(true);
    expect(scene.cheatEnabled("autopilot")).toBe(true);
    scene.nextLevel();
    expect(scene.session.levelIndex).toBe(2);
    scene.previousLevel();
    expect(scene.session.levelIndex).toBe(1);
    scene.restartLevel();
    expect(scene.session.levelIndex).toBe(1);
    shell.destroy();
  });
});
