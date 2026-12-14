// @vitest-environment happy-dom
import { beforeEach, describe, expect, it, vi } from "vitest";

// happy-dom has no canvas, so Phaser is replaced by tiny drawing stubs. This
// exercises the scene's mount, layout, render and hint code paths without a
// renderer, covering the #/play/motorcycle-simulator wiring.
vi.mock("phaser", () => {
  class Stub {
    clear(): this { return this; }
    fillStyle(): this { return this; }
    fillRect(): this { return this; }
    save(): this { return this; }
    restore(): this { return this; }
    translateCanvas(): this { return this; }
    rotateCanvas(): this { return this; }
    setOrigin(): this { return this; }
    setDepth(): this { return this; }
    setAlpha(): this { return this; }
    setText(): this { return this; }
    setColor(): this { return this; }
    setFontSize(): this { return this; }
    setPosition(): this { return this; }
    setVisible(): this { return this; }
    setSize(): this { return this; }
    setScale(): this { return this; }
    add(): this { return this; }
  }

  class Scene {
    add = {
      graphics: () => new Stub(),
      text: () => new Stub(),
      tileSprite: () => new Stub(),
      container: () => new Stub(),
    };
    scale = { width: 960, height: 640, on: () => undefined, off: () => undefined };
    input = {
      keyboard: { on: () => undefined, off: () => undefined },
      on: () => undefined,
      off: () => undefined,
    };
    cameras = { main: { setBackgroundColor: () => undefined } };
    textures = {
      exists: () => false,
      createCanvas: () => ({
        context: { fillStyle: "", fillRect: () => undefined },
        refresh: () => undefined,
      }),
    };
    events = { once: () => undefined };
    scene = { pause: () => undefined, resume: () => undefined };
    time = { delayedCall: () => ({ remove: () => undefined }) };
  }

  return {
    default: {
      Scene,
      Scenes: { Events: { SHUTDOWN: "shutdown" } },
    },
  };
});

import { GameShell } from "../../shell/GameShell";
import { motorcycleSimulatorGame } from "./index";
import type { MotorcycleSimulatorScene } from "./scene";

function mount(): { shell: GameShell; scene: MotorcycleSimulatorScene } {
  const shell = new GameShell({
    title: motorcycleSimulatorGame.meta.name,
    chips: motorcycleSimulatorGame.meta.hud?.map((chip) => ({
      key: chip.key,
      label: chip.label,
      value: chip.initial,
    })),
    pad: motorcycleSimulatorGame.meta.pad ?? null,
  });
  const game = motorcycleSimulatorGame.create({ shell });
  const scene = game.scenes[0] as MotorcycleSimulatorScene;
  scene.create();
  return { shell, scene };
}

function tick(scene: MotorcycleSimulatorScene, frames: number): void {
  for (let i = 0; i < frames; i += 1) scene.update(i * 16, 16);
}

describe("motorcycle-simulator scene", () => {
  beforeEach(() => localStorage.clear());

  it("mounts the play route with pixel art enabled", () => {
    const { shell, scene } = mount();
    expect(motorcycleSimulatorGame.meta.pixelArt).toBe(true);
    tick(scene, 30);
    expect(shell.root.querySelector("[data-shell-stage]")).not.toBeNull();
    shell.destroy();
  });

  it("renders the hint corridor and restarts the mission", () => {
    const { shell, scene } = mount();
    scene.hint();
    tick(scene, 10);
    scene.restartLevel();
    tick(scene, 10);
    expect(shell.isDialogOpen("result")).toBe(false);
    shell.destroy();
  });

  it("opens and closes the mission browser", () => {
    const { shell, scene } = mount();
    scene.openLevels();
    expect(shell.isDialogOpen("levels")).toBe(true);
    shell.hideDialog("levels");
    expect(shell.isDialogOpen("levels")).toBe(false);
    shell.destroy();
  });
});
