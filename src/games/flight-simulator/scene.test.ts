// @vitest-environment happy-dom
import { beforeEach, describe, expect, it, vi } from "vitest";

// happy-dom has no canvas, so Phaser is replaced by tiny drawing stubs. This
// exercises the scene's mount, layout, render and dialog code paths without a
// renderer, covering the #/play/flight-simulator wiring.
vi.mock("phaser", () => {
  class Stub {
    text = "";
    clear(): this { return this; }
    fillStyle(): this { return this; }
    fillRect(): this { return this; }
    setOrigin(): this { return this; }
    setDepth(): this { return this; }
    setAlpha(): this { return this; }
    setText(value: string): this { this.text = value; return this; }
    setPosition(): this { return this; }
    setVisible(): this { return this; }
  }

  class Scene {
    add = { graphics: () => new Stub(), text: () => new Stub() };
    scale = { width: 800, height: 600, on: () => undefined, off: () => undefined };
    input = { keyboard: { on: () => undefined, off: () => undefined } };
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
import { flightSimulatorGame } from "./index";
import type { FlightSimulatorScene } from "./scene";

function mount(): { shell: GameShell; scene: FlightSimulatorScene } {
  const shell = new GameShell({
    title: flightSimulatorGame.meta.name,
    chips: flightSimulatorGame.meta.hud?.map((chip) => ({
      key: chip.key,
      label: chip.label,
      value: chip.initial,
    })),
    pad: flightSimulatorGame.meta.pad ?? null,
  });
  const game = flightSimulatorGame.create({ shell });
  const scene = game.scenes[0] as FlightSimulatorScene;
  scene.create();
  return { shell, scene };
}

function tick(scene: FlightSimulatorScene, frames: number): void {
  for (let i = 0; i < frames; i += 1) scene.update(i * 16, 16);
}

describe("flight-simulator scene", () => {
  beforeEach(() => localStorage.clear());

  it("mounts the flight scene and renders frames", () => {
    const { shell, scene } = mount();
    tick(scene, 30);
    expect(scene.session.levelIndex).toBeGreaterThanOrEqual(1);
    expect(scene.session.state.onGround).toBe(true);
    expect(scene.session.state.altitude).toBe(0);
    expect(scene.session.state.posY).toBeLessThanOrEqual(0);
    expect(shell.root.querySelector("[data-shell-stage]")).not.toBeNull();
    shell.destroy();
  });

  it("opens help, mission list dialogs and restarts", () => {
    const { shell, scene } = mount();
    scene.toggleHelp();
    expect(shell.isDialogOpen("help")).toBe(true);
    shell.hideDialog("help");

    scene.toggleLevels();
    expect(shell.isDialogOpen("levels")).toBe(true);
    shell.hideDialog("levels");

    const level = scene.session.levelIndex;
    scene.nextLevel();
    expect(scene.session.levelIndex).toBe(level + 1);
    scene.restartLevel();
    expect(scene.session.state.gameOver).toBe(false);
    tick(scene, 5);
    shell.destroy();
  });

  it("advances the run until the mission ends", () => {
    const { shell, scene } = mount();
    // Dive into the ground band repeatedly: obstacles or the time limit end it.
    for (let i = 0; i < 4000 && !scene.session.state.gameOver; i += 1) {
      scene.update(i * 16, 16);
    }
    expect(scene.session.state.gameOver).toBe(true);
    tick(scene, 5);
    shell.destroy();
  });
});
