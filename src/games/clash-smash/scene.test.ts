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
    "strokeRect",
    "strokeRoundedRect",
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
    };
    scale = { width: 960, height: 540, on: () => undefined, off: () => undefined };
    input = {
      on: () => undefined,
      off: () => undefined,
      keyboard: { on: () => undefined, off: () => undefined },
    };
    cameras = { main: { setBackgroundColor: () => undefined } };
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
import { clashSmashGame } from "./index";
import type { ClashSmashScene } from "./scene";

function mount(): {
  shell: GameShell;
  scene: ClashSmashScene;
  game: ReturnType<typeof clashSmashGame.create>;
} {
  const shell = new GameShell({
    title: clashSmashGame.meta.name,
    chips: clashSmashGame.meta.hud?.map((chip) => ({
      key: chip.key,
      label: chip.label,
      value: chip.initial,
    })),
    pad: clashSmashGame.meta.pad ?? null,
  });
  const game = clashSmashGame.create({ shell });
  const scene = game.scenes[0] as ClashSmashScene;
  scene.create();
  return { shell, scene, game };
}

function tick(scene: ClashSmashScene, frames: number): void {
  for (let step = 0; step < frames; step += 1) scene.update(0, 16);
}

describe("clash-smash scene", () => {
  beforeEach(() => localStorage.clear());

  it("mounts, ticks and renders without a canvas", () => {
    const { shell, scene, game } = mount();
    tick(scene, 240);
    expect(shell.root.querySelectorAll(".shell-chip b").length).toBeGreaterThan(0);
    expect(scene.session.run.phase).toBe("play");
    expect(scene.session.run.enemies.length).toBeGreaterThan(0);

    game.help?.();
    expect(shell.isDialogOpen("help")).toBe(true);
    game.cheats?.();
    expect(shell.isDialogOpen("cheats")).toBe(true);
    game.pause?.(true);
    game.pause?.(false);
    game.restart?.();
    expect(scene.session.run.phase).toBe("play");
    expect(scene.session.run.time).toBe(0);
    shell.destroy();
  });

  it("opens the result dialog when a cleared wave lets the hero reach the gate", () => {
    const { shell, scene } = mount();
    scene.session.run.hero.x = scene.session.run.gate.x;
    scene.session.run.hero.y = scene.session.run.gate.y;
    scene.session.cheatKillAll();
    tick(scene, 3);
    expect(scene.session.run.phase).toBe("win");
    expect(shell.isDialogOpen("result")).toBe(true);
    shell.destroy();
  });

  it("keeps hint, god mode, cheats and stage skip working", () => {
    const { shell, scene } = mount();
    scene.hint();
    expect(scene.session.hintOn).toBe(true);
    expect(scene.session.toggleGod()).toBe(true);
    expect(scene.session.run.god).toBe(true);
    expect(scene.session.toggleGod()).toBe(false);
    scene.session.cheatHeal();
    expect(scene.session.run.hero.hp).toBe(scene.session.run.hero.maxHp);
    const level = scene.session.levelIndex;
    scene.skipStage();
    expect(scene.session.levelIndex).toBe(level + 1);
    tick(scene, 30);
    shell.destroy();
  });
});
