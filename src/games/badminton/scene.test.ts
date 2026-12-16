// @vitest-environment happy-dom
import { beforeEach, describe, expect, it, vi } from "vitest";

// happy-dom has no canvas, so Phaser is replaced by tiny drawing stubs. This
// exercises the scene's layout/render/dialog code paths without a renderer.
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
    closePath(): this {
      return this;
    }
    fillCircle(): this {
      return this;
    }
    fillEllipse(): this {
      return this;
    }
    fillPath(): this {
      return this;
    }
    fillRect(): this {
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
    lineTo(): this {
      return this;
    }
    moveTo(): this {
      return this;
    }
    setAlpha(): this {
      return this;
    }
    setColor(): this {
      return this;
    }
    setFontSize(): this {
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
    strokeEllipse(): this {
      return this;
    }
    strokePath(): this {
      return this;
    }
    strokeRect(): this {
      return this;
    }
  }

  class Scene {
    add = {
      container: () => new Stub(),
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
import { badmintonGame } from "./index";
import type { BadmintonScene } from "./scene";

function mount(): {
  shell: GameShell;
  scene: BadmintonScene;
  game: ReturnType<typeof badmintonGame.create>;
} {
  const shell = new GameShell({
    title: badmintonGame.meta.name,
    chips: badmintonGame.meta.hud?.map((chip) => ({
      key: chip.key,
      label: chip.label,
      value: chip.initial,
    })),
    pad: badmintonGame.meta.pad ?? null,
  });
  const game = badmintonGame.create({ shell });
  const scene = game.scenes[0] as BadmintonScene;
  scene.create();
  return { shell, scene, game };
}

describe("badminton scene", () => {
  beforeEach(() => localStorage.clear());

  it("mounts, ticks and renders without a canvas", () => {
    const { shell, scene, game } = mount();
    for (let step = 0; step < 120; step += 1) scene.update(0, 16);
    const chips = shell.root.querySelectorAll(".shell-chip b");
    expect(chips.length).toBeGreaterThan(0);
    game.help?.();
    expect(shell.isDialogOpen("help")).toBe(true);
    game.cheats?.();
    expect(shell.isDialogOpen("cheats")).toBe(true);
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
    expect(scene.toggleCheat("auto")).toBe(true);
    expect(scene.cheatEnabled("auto")).toBe(true);
    scene.goLevel(1);
    expect(scene.session.levelIndex).toBe(2);
    scene.restartLevel();
    expect(scene.session.levelIndex).toBe(2);
    shell.destroy();
  });

  it("declares the pixel-art renderer", () => {
    expect(badmintonGame.meta.pixelArt).toBe(true);
  });

  it("renders a live rally with the shuttle trail and landing marker", () => {
    const { shell, scene } = mount();
    scene.hint();
    scene.session.state.server = 0;
    scene.session.state.phase = "serve";
    for (let step = 0; step < 5; step += 1) scene.update(0, 16);
    scene.session.swing("auto");
    expect(scene.session.state.phase).toBe("rally");
    expect(scene.session.state.shuttle?.live).toBe(true);
    for (let step = 0; step < 90; step += 1) scene.update(0, 16);
    shell.destroy();
  });
});
