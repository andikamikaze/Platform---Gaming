// @vitest-environment happy-dom
import { beforeEach, describe, expect, it, vi } from "vitest";

// happy-dom has no canvas, so Phaser is replaced by tiny drawing stubs. This
// exercises the scene's layout/render/dialog code paths without a renderer.
vi.mock("phaser", () => {
  const methods = [
    "add",
    "arc",
    "beginPath",
    "clear",
    "closePath",
    "fillCircle",
    "fillEllipse",
    "fillGradientStyle",
    "fillPath",
    "fillRect",
    "fillRoundedRect",
    "fillStyle",
    "fillTriangle",
    "lineBetween",
    "lineStyle",
    "lineTo",
    "moveTo",
    "setAlpha",
    "setColor",
    "setFontSize",
    "setOrigin",
    "setPosition",
    "setText",
    "setVisible",
    "strokeCircle",
    "strokePath",
    "strokeRoundedRect",
  ] as const;

  class Stub {
    [key: string]: unknown;
    constructor() {
      for (const name of methods) this[name] = () => this;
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
    scale = { width: 960, height: 540, on: () => undefined, off: () => undefined };
    input = {
      on: () => undefined,
      off: () => undefined,
      keyboard: { on: () => undefined, off: () => undefined },
      mouse: { disableContextMenu: () => undefined },
    };
    cameras = { main: { setBackgroundColor: () => undefined } };
    events = { once: () => undefined };
    scene = { pause: () => undefined, resume: () => undefined };
  }

  return {
    default: {
      Scene,
      Scenes: { Events: { SHUTDOWN: "shutdown" } },
      Math: { Vector2 },
    },
  };
});

import { GameShell } from "../../shell/GameShell";
import { stickmanFighterGame } from "./index";
import type { StickmanFighterScene } from "./scene";

function mount(): { shell: GameShell; scene: StickmanFighterScene; game: ReturnType<typeof stickmanFighterGame.create> } {
  const shell = new GameShell({
    title: stickmanFighterGame.meta.name,
    chips: stickmanFighterGame.meta.hud?.map((chip) => ({ key: chip.key, label: chip.label, value: chip.initial })),
    pad: stickmanFighterGame.meta.pad ?? null,
  });
  const game = stickmanFighterGame.create({ shell });
  const scene = game.scenes[0] as StickmanFighterScene;
  scene.create();
  return { shell, scene, game };
}

function tick(scene: StickmanFighterScene, frames: number): void {
  for (let step = 0; step < frames; step += 1) scene.update(0, 16);
}

function startDuel(shell: GameShell): void {
  const start = shell.root.querySelector<HTMLButtonElement>(
    '[data-overlay="dialog-menu"] .shell-overlay-actions .shell-button.primary',
  );
  expect(start).not.toBeNull();
  start?.click();
}

describe("stickman-fighter scene", () => {
  beforeEach(() => localStorage.clear());

  it("mounts, opens the hero menu and starts a duel", () => {
    const { shell, scene } = mount();
    tick(scene, 10);
    expect(shell.isDialogOpen("menu")).toBe(true);
    startDuel(shell);
    expect(shell.isDialogOpen("menu")).toBe(false);
    expect(scene.session.state.phase).toBe("intro");
    tick(scene, 120);
    expect(scene.session.state.phase).toBe("fight");
    shell.destroy();
  });

  it("opens help, cheats and the result dialog, then restarts", () => {
    const { shell, scene, game } = mount();
    startDuel(shell);
    tick(scene, 120);
    expect(scene.session.state.phase).toBe("fight");
    scene.session.cheatWinRound();
    tick(scene, 240);
    expect(shell.isDialogOpen("result")).toBe(true);

    game.help?.();
    expect(shell.isDialogOpen("help")).toBe(true);
    game.cheats?.();
    expect(shell.isDialogOpen("cheats")).toBe(true);

    game.restart?.();
    expect(scene.session.state.phase).toBe("intro");
    expect(shell.isDialogOpen("result")).toBe(false);
    shell.destroy();
  });

  it("keeps the hint toggle and hero selection working", () => {
    const { shell, scene } = mount();
    scene.toggleHint();
    expect(scene.session.hintOn).toBe(true);
    const heroes = shell.root.querySelectorAll<HTMLButtonElement>(
      '[data-overlay="dialog-menu"] [data-row="heroes"] .shell-button',
    );
    expect(heroes.length).toBe(3);
    heroes[2]?.click();
    expect(scene.session.hero).toBe(2);
    tick(scene, 30);
    shell.destroy();
  });

  it("pauses through the shared shell without advancing the sim", () => {
    const { shell, scene } = mount();
    startDuel(shell);
    tick(scene, 5);
    shell.setPaused(true);
    const before = scene.session.state.t;
    tick(scene, 30);
    expect(scene.session.state.t).toBe(before);
    shell.setPaused(false);
    tick(scene, 30);
    expect(scene.session.state.t).toBeGreaterThan(before);
    shell.destroy();
  });
});
