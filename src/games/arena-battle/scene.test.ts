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
    "fillPoints",
    "fillRect",
    "fillStyle",
    "lineBetween",
    "lineStyle",
    "lineTo",
    "moveTo",
    "setAlpha",
    "setColor",
    "setFontSize",
    "setOrigin",
    "setPosition",
    "setScale",
    "setSize",
    "setText",
    "setVisible",
    "setWordWrapWidth",
    "strokeCircle",
    "strokeEllipse",
    "strokePath",
    "strokePoints",
    "strokeRect",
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
      container: () => new Stub(),
      tileSprite: () => new Stub(),
    };
    textures = {
      exists: () => false,
      createCanvas: () => ({
        context: { fillStyle: "", fillRect: () => undefined },
        refresh: () => undefined,
      }),
    };
    scale = { width: 960, height: 540, on: () => undefined, off: () => undefined };
    input = {
      on: () => undefined,
      off: () => undefined,
      keyboard: { on: () => undefined, off: () => undefined },
      mouse: { disableContextMenu: () => undefined },
      activePointer: { isDown: false },
    };
    cameras = { main: { setBackgroundColor: () => undefined, shake: () => undefined } };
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
import { arenaBattleGame } from "./index";
import type { ArenaBattleScene } from "./scene";

function mount(): {
  shell: GameShell;
  scene: ArenaBattleScene;
  game: ReturnType<typeof arenaBattleGame.create>;
} {
  const shell = new GameShell({
    title: arenaBattleGame.meta.name,
    chips: arenaBattleGame.meta.hud?.map((chip) => ({
      key: chip.key,
      label: chip.label,
      value: chip.initial,
    })),
    pad: arenaBattleGame.meta.pad ?? null,
  });
  const game = arenaBattleGame.create({ shell });
  const scene = game.scenes[0] as ArenaBattleScene;
  scene.create();
  return { shell, scene, game };
}

function tick(scene: ArenaBattleScene, frames: number): void {
  for (let step = 0; step < frames; step += 1) scene.update(0, 16);
}

describe("arena-battle scene", () => {
  beforeEach(() => localStorage.clear());

  it("mounts, ticks and renders without a canvas", () => {
    const { shell, scene, game } = mount();
    tick(scene, 240);
    const chips = shell.root.querySelectorAll(".shell-chip b");
    expect(chips.length).toBeGreaterThan(0);
    expect(scene.session.state.phase).toBe("play");

    game.help?.();
    expect(shell.isDialogOpen("help")).toBe(true);
    game.cheats?.();
    expect(shell.isDialogOpen("cheats")).toBe(true);
    game.pause?.(true);
    game.pause?.(false);
    game.restart?.();
    expect(scene.session.state.phase).toBe("countdown");
    shell.destroy();
  });

  it("opens the result dialog when a cheated goal ends the match", () => {
    const { shell, scene } = mount();
    scene.session.cheatGoal();
    tick(scene, 360);
    expect(scene.session.state.phase).toBe("done");
    expect(shell.isDialogOpen("result")).toBe(true);
    shell.destroy();
  });

  it("keeps the hint, fighter and pad toggles working", () => {
    const { shell, scene } = mount();
    scene.hint();
    expect(scene.session.hintOn).toBe(true);
    const before = scene.session.fighter;
    scene.cycleFighter(1);
    expect(scene.session.fighter).toBe((before + 1) % 4);
    tick(scene, 30);
    shell.destroy();
  });
});
