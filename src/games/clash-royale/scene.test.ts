// @vitest-environment happy-dom
import { beforeEach, describe, expect, it, vi } from "vitest";

// happy-dom has no canvas, so Phaser is replaced by tiny drawing stubs. This
// exercises the scene's layout/render/dialog code paths without a renderer.
vi.mock("phaser", () => {
  const methods = [
    "add",
    "beginPath",
    "clear",
    "closePath",
    "fillCircle",
    "fillEllipse",
    "fillPath",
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
    "setSize",
    "setText",
    "setVisible",
    "setWordWrapWidth",
    "strokeCircle",
    "strokePath",
    "strokeRect",
  ] as const;

  class Stub {
    [key: string]: unknown;
    constructor() {
      for (const name of methods) this[name] = () => this;
    }
  }

  class Scene {
    add = {
      graphics: () => new Stub(),
      text: () => new Stub(),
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
    };
    cameras = { main: { setBackgroundColor: () => undefined, shake: () => undefined } };
    events = { once: () => undefined };
    scene = { pause: () => undefined, resume: () => undefined };
  }

  return {
    default: {
      Scene,
      Scenes: { Events: { SHUTDOWN: "shutdown" } },
      Math: { Vector2: class Vector2 {} },
    },
  };
});

import { GameShell } from "../../shell/GameShell";
import { clashRoyaleGame } from "./index";
import type { ClashRoyaleScene } from "./scene";

function mount(): {
  shell: GameShell;
  scene: ClashRoyaleScene;
  game: ReturnType<typeof clashRoyaleGame.create>;
} {
  const shell = new GameShell({
    title: clashRoyaleGame.meta.name,
    chips: clashRoyaleGame.meta.hud?.map((chip) => ({
      key: chip.key,
      label: chip.label,
      value: chip.initial,
    })),
    pad: clashRoyaleGame.meta.pad ?? null,
  });
  const game = clashRoyaleGame.create({ shell });
  const scene = game.scenes[0] as ClashRoyaleScene;
  scene.create();
  return { shell, scene, game };
}

function tick(scene: ClashRoyaleScene, frames: number): void {
  for (let step = 0; step < frames; step += 1) scene.update(0, 16);
}

/**
 * The bot's first deploy is random-timed, so a fixed tick count occasionally
 * left the arena empty. Run until something spawned, with a bounded budget.
 */
function tickUntilArena(scene: ClashRoyaleScene, maxFrames = 1200): void {
  for (let step = 0; step < maxFrames; step += 1) {
    if (scene.session.state.units.length + scene.session.state.buildings.length > 0) return;
    scene.update(0, 16);
  }
}

describe("clash-royale scene", () => {
  beforeEach(() => localStorage.clear());

  it("mounts, ticks and renders without a canvas", () => {
    const { shell, scene, game } = mount();
    tick(scene, 240);
    tickUntilArena(scene);
    expect(shell.root.querySelectorAll(".shell-chip b").length).toBeGreaterThan(0);
    expect(scene.session.state.phase).toBe("play");
    expect(scene.session.state.units.length + scene.session.state.buildings.length).toBeGreaterThan(0);

    game.help?.();
    expect(shell.isDialogOpen("help")).toBe(true);
    game.cheats?.();
    expect(shell.isDialogOpen("cheats")).toBe(true);
    game.pause?.(true);
    game.pause?.(false);
    game.restart?.();
    expect(scene.session.state.phase).toBe("play");
    expect(scene.session.state.timeLeft).toBe(180);
    shell.destroy();
  });

  it("opens the result dialog when a cheated win ends the match", () => {
    const { shell, scene } = mount();
    scene.session.cheatWin();
    tick(scene, 5);
    expect(scene.session.state.phase).toBe("over");
    expect(scene.session.state.winner).toBe("player");
    expect(shell.isDialogOpen("result")).toBe(true);
    shell.destroy();
  });

  it("keeps hint, card selection and cheats working", () => {
    const { shell, scene } = mount();
    scene.hint();
    expect(scene.session.hintOn).toBe(true);
    scene.session.select(0);
    expect(scene.session.state.selected).toBe(0);
    scene.session.cheatElixir();
    expect(scene.session.state.elixir).toBe(10);
    expect(scene.session.toggleFreeze()).toBe(true);
    expect(scene.session.toggleFreeze()).toBe(false);
    tick(scene, 30);
    shell.destroy();
  });
});
