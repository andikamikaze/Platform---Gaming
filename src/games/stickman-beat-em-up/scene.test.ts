// @vitest-environment happy-dom
import { beforeEach, describe, expect, it, vi } from "vitest";

// happy-dom has no canvas/WebGL, so Phaser is replaced by tiny drawing stubs.
// This exercises the scene's create/update/render/dialog code paths without a
// renderer, the closest headless check to mounting #/play/stickman-beat-em-up.
vi.mock("phaser", () => {
  const methods = [
    "arc",
    "beginPath",
    "clear",
    "closePath",
    "fillCircle",
    "fillEllipse",
    "fillGradientStyle",
    "fillPath",
    "fillRect",
    "fillStyle",
    "fillTriangle",
    "lineBetween",
    "lineStyle",
    "lineTo",
    "moveTo",
    "restore",
    "rotateCanvas",
    "save",
    "setAlpha",
    "setColor",
    "setDepth",
    "setFontSize",
    "setOrigin",
    "setPosition",
    "setSize",
    "setStyle",
    "setText",
    "setVisible",
    "strokeCircle",
    "strokeEllipse",
    "strokeRect",
    "translateCanvas",
  ] as const;

  class Stub {
    [key: string]: unknown;
    constructor() {
      for (const name of methods) this[name] = () => this;
    }
  }

  class CanvasTextureStub {
    context = {
      fillStyle: "#000000",
      fillRect: (..._args: unknown[]): void => undefined,
    };
    refresh(): this {
      return this;
    }
  }

  class Scene {
    add = {
      graphics: () => new Stub(),
      text: () => new Stub(),
      tileSprite: () => new Stub(),
    };
    textures = {
      exists: (): boolean => false,
      createCanvas: (..._args: unknown[]): CanvasTextureStub => new CanvasTextureStub(),
    };
    scale = { width: 960, height: 540, on: () => undefined, off: () => undefined };
    input = {
      on: () => undefined,
      off: () => undefined,
      mouse: { disableContextMenu: () => undefined },
      keyboard: { on: () => undefined, off: () => undefined },
    };
    cameras = { main: { setBackgroundColor: () => undefined } };
    events = { once: () => undefined };
  }

  return {
    default: {
      Scene,
      Scenes: { Events: { SHUTDOWN: "shutdown" } },
    },
  };
});

import { GameShell } from "../../shell/GameShell";
import { stickmanBeatEmUpGame } from "./index";
import type { StickmanBeatEmUpScene } from "./scene";

function mount(): { shell: GameShell; scene: StickmanBeatEmUpScene; game: ReturnType<typeof stickmanBeatEmUpGame.create> } {
  const shell = new GameShell({
    title: stickmanBeatEmUpGame.meta.name,
    chips: stickmanBeatEmUpGame.meta.hud?.map((chip) => ({ key: chip.key, label: chip.label, value: chip.initial })),
    pad: stickmanBeatEmUpGame.meta.pad ?? null,
  });
  const game = stickmanBeatEmUpGame.create({ shell });
  const scene = game.scenes[0] as StickmanBeatEmUpScene;
  scene.create();
  return { shell, scene, game };
}

function tick(scene: StickmanBeatEmUpScene, frames: number): void {
  for (let step = 0; step < frames; step += 1) scene.update(0, 16);
}

function clickPrimary(shell: GameShell, dialog: string): void {
  const button = shell.root.querySelector(`[data-overlay="dialog-${dialog}"] .shell-button.primary`);
  expect(button).toBeInstanceOf(HTMLElement);
  (button as HTMLElement).click();
}

describe("stickman-beat-em-up scene", () => {
  beforeEach(() => localStorage.clear());

  it("mounts, starts from the ready dialog and plays", () => {
    const { shell, scene, game } = mount();
    tick(scene, 3);
    expect(shell.isDialogOpen("ready")).toBe(true);
    clickPrimary(shell, "ready");
    expect(shell.isDialogOpen("ready")).toBe(false);
    expect(scene.session.phase).toBe("play");
    tick(scene, 120);
    expect(scene.session.state.foes.length).toBeGreaterThan(0);
    expect(shell.root.querySelectorAll(".shell-chip b").length).toBeGreaterThan(0);

    game.help?.();
    expect(shell.isDialogOpen("help")).toBe(true);
    game.cheats?.();
    expect(shell.isDialogOpen("cheats")).toBe(true);
    game.pause?.(true);
    game.pause?.(false);
    game.restart?.();
    expect(scene.session.phase).toBe("play");
    shell.destroy();
  });

  it("opens the result dialog when the boss is defeated with cheats", () => {
    const { shell, scene } = mount();
    clickPrimary(shell, "ready");
    tick(scene, 2);
    scene.toggleCheat("god");
    scene.cheatAction("boss");
    scene.cheatAction("clear");
    expect(scene.session.phase).toBe("win");
    expect(shell.isDialogOpen("result")).toBe(true);
    shell.destroy();
  });

  it("keeps cheats and level navigation working", () => {
    const { shell, scene } = mount();
    scene.toggleCheat("god");
    expect(scene.session.cheats.god).toBe(true);
    scene.toggleCheat("god");
    expect(scene.session.cheats.god).toBe(false);
    scene.loadLevel(7);
    expect(scene.session.levelIndex).toBe(7);
    expect(scene.session.phase).toBe("play");
    scene.reseedStage();
    expect(scene.session.levelIndex).toBe(7);
    tick(scene, 30);
    shell.destroy();
  });

  it("supports daily runs, options and unlocked level play", () => {
    const { shell, scene } = mount();
    clickPrimary(shell, "ready");
    scene.setOption("shake", false);
    expect(scene.options.shake).toBe(false);
    expect(localStorage.getItem("gamespace.v2.stickman-beat-em-up.options")).toContain("shake");
    expect(scene.keysFor("guard")).toContain("ShiftLeft");
    scene.beginRebind("attack");
    expect(scene.rebinding).toBe("attack");
    scene.startDaily();
    expect(scene.session.isDaily).toBe(true);
    expect(scene.session.phase).toBe("play");
    scene.playLevel(1);
    expect(scene.session.isDaily).toBe(false);
    expect(scene.session.levelIndex).toBe(1);
    tick(scene, 30);
    shell.destroy();
  });
});
