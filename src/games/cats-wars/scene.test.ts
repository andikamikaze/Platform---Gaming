// @vitest-environment happy-dom
import { beforeEach, describe, expect, it, vi } from "vitest";

// happy-dom has no canvas, so Phaser is replaced by tiny drawing stubs. This
// exercises the scene's mount, terrain paint, render, HUD and dialog code paths
// without a renderer.
vi.mock("phaser", () => {
  const methods = [
    "clear",
    "fillStyle",
    "fillRect",
    "fillCircle",
    "fillTriangle",
    "fillEllipse",
    "fillRoundedRect",
    "lineStyle",
    "lineBetween",
    "strokeRect",
    "strokeCircle",
    "strokeRoundedRect",
    "beginPath",
    "moveTo",
    "lineTo",
    "arc",
    "strokePath",
    "setOrigin",
    "setAlpha",
    "setText",
    "setColor",
    "setPosition",
    "setVisible",
    "setScale",
    "add",
  ] as const;

  class Stub {
    [key: string]: unknown;
    constructor() {
      for (const name of methods) this[name] = () => this;
    }
  }

  class CanvasTextureStub {
    private readonly ctx = {
      createImageData: (width: number, height: number) => ({
        data: new Uint8ClampedArray(width * height * 4),
        width,
        height,
      }),
      putImageData: () => undefined,
    };
    getContext() {
      return this.ctx;
    }
    refresh() {}
  }

  const texture = new CanvasTextureStub();

  class Scene {
    add = {
      container: () => new Stub(),
      graphics: () => new Stub(),
      text: () => new Stub(),
      image: () => new Stub(),
    };
    textures = {
      exists: () => false,
      get: () => texture,
      createCanvas: () => texture,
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
    tweens = { add: () => ({ stop: () => undefined }) };
    time = {
      delayedCall: (_delay: number, callback: () => void) => {
        callback();
        return {};
      },
    };
  }

  return {
    default: {
      Scene,
      Textures: { CanvasTexture: CanvasTextureStub },
      Scenes: { Events: { SHUTDOWN: "shutdown" } },
    },
  };
});

import { GameShell } from "../../shell/GameShell";
import { catsWarsGame } from "./index";
import type { CatsWarsScene } from "./scene";

function mount(): {
  shell: GameShell;
  scene: CatsWarsScene;
  game: ReturnType<typeof catsWarsGame.create>;
} {
  const shell = new GameShell({
    title: catsWarsGame.meta.name,
    chips: catsWarsGame.meta.hud?.map((chip) => ({
      key: chip.key,
      label: chip.label,
      value: chip.initial,
    })),
    pad: catsWarsGame.meta.pad ?? null,
  });
  const game = catsWarsGame.create({ shell });
  const scene = game.scenes[0] as CatsWarsScene;
  scene.create();
  return { shell, scene, game };
}

function tick(scene: CatsWarsScene, frames: number): void {
  for (let step = 0; step < frames; step += 1) scene.update(step * 16, 16);
}

function clickButton(shell: GameShell, label: string): void {
  const button = [...shell.root.querySelectorAll("button")].find(
    (node) => node.textContent?.trim() === label,
  );
  button?.click();
}

describe("cats-wars scene", () => {
  beforeEach(() => localStorage.clear());

  it("mounts, paints the terrain and plays a shot without a canvas", () => {
    const { shell, scene, game } = mount();
    expect(scene.session.state.phase).toBe("aim");

    const weaponsButton = [...shell.root.querySelectorAll(".stage-weapons")].find(
      (node) => node.textContent?.includes("Senjata"),
    );
    expect(weaponsButton).toBeTruthy();
    (weaponsButton as HTMLButtonElement | undefined)?.click();
    expect(shell.isDialogOpen("weapons")).toBe(true);
    shell.hideDialog("weapons");

    tick(scene, 8);

    scene.session.startCharge();
    scene.session.state.power = 60;
    scene.session.releaseCharge();
    expect(scene.session.state.projs.length + scene.session.state.pending.length).toBeGreaterThan(0);
    tick(scene, 20);

    expect(shell.root.querySelectorAll(".shell-chip b").length).toBeGreaterThan(0);

    game.help?.();
    expect(shell.isDialogOpen("help")).toBe(true);
    shell.hideDialog("help");
    game.cheats?.();
    expect(shell.isDialogOpen("cheats")).toBe(true);
    clickButton(shell, "Heal team");
    shell.hideDialog("cheats");

    game.pause?.(true);
    game.pause?.(false);
    game.restart?.();
    expect(scene.session.levelIndex).toBe(1);
    shell.destroy();
  });

  it("opens the result dialog when the battle ends", () => {
    const { shell, scene } = mount();
    tick(scene, 4);
    scene.session.cheatAction("kill");
    for (let i = 0; i < 60 * 6 && scene.session.state.phase !== "over"; i += 1) {
      scene.update(i * 16, 16);
    }
    expect(scene.session.state.phase).toBe("over");
    expect(scene.session.state.winner).toBe(0);
    expect(shell.isDialogOpen("result")).toBe(true);

    clickButton(shell, "Next level");
    expect(shell.isDialogOpen("result")).toBe(false);
    expect(scene.session.levelIndex).toBe(2);
    shell.destroy();
  });
});
