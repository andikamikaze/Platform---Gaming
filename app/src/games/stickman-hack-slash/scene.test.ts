// @vitest-environment happy-dom
import { beforeEach, describe, expect, it, vi } from "vitest";

// happy-dom has no canvas, so Phaser is replaced by tiny drawing stubs. This
// exercises the scene's create/update/render/dialog code paths without a
// renderer, which is the closest check to mounting #/play/stickman-hack-slash.
vi.mock("phaser", () => {
  const methods = [
    "arc",
    "beginPath",
    "clear",
    "closePath",
    "fillCircle",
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
  }

  return {
    default: {
      Scene,
      Scenes: { Events: { SHUTDOWN: "shutdown" } },
    },
  };
});

import { GameShell } from "../../shell/GameShell";
import { stickmanHackSlashGame } from "./index";
import type { StickmanHackSlashScene } from "./scene";

function mount(): { shell: GameShell; scene: StickmanHackSlashScene; game: ReturnType<typeof stickmanHackSlashGame.create> } {
  const shell = new GameShell({
    title: stickmanHackSlashGame.meta.name,
    chips: stickmanHackSlashGame.meta.hud?.map((chip) => ({ key: chip.key, label: chip.label, value: chip.initial })),
    pad: stickmanHackSlashGame.meta.pad ?? null,
  });
  const game = stickmanHackSlashGame.create({ shell });
  const scene = game.scenes[0] as StickmanHackSlashScene;
  scene.create();
  return { shell, scene, game };
}

function tick(scene: StickmanHackSlashScene, frames: number): void {
  for (let step = 0; step < frames; step += 1) scene.update(0, 16);
}

function clickPrimary(shell: GameShell, dialog: string): void {
  const button = shell.root.querySelector(`[data-overlay="dialog-${dialog}"] .shell-button.primary`);
  expect(button).toBeInstanceOf(HTMLElement);
  (button as HTMLElement).click();
}

describe("stickman-hack-slash scene", () => {
  beforeEach(() => localStorage.clear());

  it("mounts, starts from the menu and reaches the play phase", () => {
    const { shell, scene, game } = mount();
    tick(scene, 3);
    expect(shell.isDialogOpen("menu")).toBe(true);
    clickPrimary(shell, "menu");
    expect(shell.isDialogOpen("menu")).toBe(false);
    expect(scene.session.phase).toBe("count");
    tick(scene, 120);
    expect(scene.session.phase).toBe("play");
    expect(shell.root.querySelectorAll(".shell-chip b").length).toBeGreaterThan(0);

    game.help?.();
    expect(shell.isDialogOpen("help")).toBe(true);
    game.cheats?.();
    expect(shell.isDialogOpen("cheats")).toBe(true);
    game.pause?.(true);
    game.pause?.(false);
    game.restart?.();
    expect(scene.session.phase).toBe("count");
    shell.destroy();
  });

  it("opens the result dialog when a skipped round ends", () => {
    const { shell, scene } = mount();
    clickPrimary(shell, "menu");
    tick(scene, 120);
    expect(scene.session.phase).toBe("play");
    scene.cheatAction("skip");
    tick(scene, 2);
    expect(scene.session.phase).toBe("end");
    expect(scene.session.sim.winner).toBe(0);
    expect(shell.isDialogOpen("result")).toBe(true);
    shell.destroy();
  });

  it("keeps hint, cheats and level navigation working", () => {
    const { shell, scene } = mount();
    scene.toggleHint();
    expect(scene.session.hintOn).toBe(true);
    scene.toggleCheat("god");
    expect(scene.session.cheats.god).toBe(true);
    scene.toggleCheat("god");
    expect(scene.session.cheats.god).toBe(false);
    scene.loadLevel(7);
    expect(scene.session.levelIndex).toBe(7);
    expect(scene.session.phase).toBe("count");
    tick(scene, 30);
    shell.destroy();
  });
});
