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
    scale = { width: 900, height: 640, on: () => undefined, off: () => undefined };
    input = {
      keyboard: { on: () => undefined, off: () => undefined },
      mouse: { disableContextMenu: () => undefined },
      on: () => undefined,
      off: () => undefined,
    };
    cameras = { main: { setBackgroundColor: () => undefined, shake: () => undefined } };
    events = { once: () => undefined };
    scene = { pause: () => undefined, resume: () => undefined };
  }

  return {
    default: {
      Scene,
      Scenes: { Events: { SHUTDOWN: "shutdown" } },
    },
  };
});

import { GameShell } from "../../shell/GameShell";
import { miniSoccerGame } from "./index";
import type { MiniSoccerScene } from "./scene";

function mount(): {
  shell: GameShell;
  scene: MiniSoccerScene;
  game: ReturnType<typeof miniSoccerGame.create>;
} {
  const shell = new GameShell({
    title: miniSoccerGame.meta.name,
    chips: miniSoccerGame.meta.hud?.map((chip) => ({
      key: chip.key,
      label: chip.label,
      value: chip.initial,
    })),
    pad: miniSoccerGame.meta.pad ?? null,
  });
  const game = miniSoccerGame.create({ shell });
  const scene = game.scenes[0] as MiniSoccerScene;
  scene.create();
  return { shell, scene, game };
}

describe("mini-soccer scene", () => {
  beforeEach(() => localStorage.clear());

  it("mounts, ticks and renders without a canvas", () => {
    const { shell, scene, game } = mount();
    for (let step = 0; step < 180; step += 1) scene.update(0, 16);
    const chips = shell.root.querySelectorAll(".shell-chip b");
    expect(chips.length).toBeGreaterThan(0);
    game.help?.();
    expect(shell.isDialogOpen("help")).toBe(true);
    game.cheats?.();
    expect(shell.isDialogOpen("cheats")).toBe(true);
    game.pause?.(true);
    game.pause?.(false);
    game.restart?.();
    expect(scene.session.state.phase).toBe("kickoff");
    shell.destroy();
  });

  it("opens the result dialog after a cheat clear", () => {
    const { shell, scene } = mount();
    scene.cheatClear();
    expect(scene.session.state.phase).toBe("clear");
    expect(shell.isDialogOpen("result")).toBe(true);
    shell.destroy();
  });

  it("hints, toggles cheats and navigates levels", () => {
    const { shell, scene } = mount();
    scene.hint();
    expect(scene.session.hintOn).toBe(true);
    expect(scene.toggleCheat("biggoal")).toBe(true);
    expect(scene.cheatEnabled("biggoal")).toBe(true);
    expect(scene.session.state.mouthHalf).toBe(96);
    scene.goLevel(1);
    expect(scene.session.levelIndex).toBe(2);
    scene.restartLevel();
    expect(scene.session.levelIndex).toBe(2);
    shell.destroy();
  });
});
