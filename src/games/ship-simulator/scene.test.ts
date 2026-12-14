// @vitest-environment happy-dom
import { beforeEach, describe, expect, it, vi } from "vitest";

// happy-dom has no canvas, so Phaser is replaced by tiny drawing stubs. This
// exercises the scene's mount, layout, render and session wiring without a
// renderer, covering the #/play/ship-simulator path.
vi.mock("phaser", () => {
  class Stub {
    clear(): this { return this; }
    fillStyle(): this { return this; }
    fillRect(): this { return this; }
    setOrigin(): this { return this; }
    setAlpha(): this { return this; }
    setShadow(): this { return this; }
    setText(): this { return this; }
    setPosition(): this { return this; }
    setVisible(): this { return this; }
    setScale(): this { return this; }
    add(): this { return this; }
  }

  class Scene {
    add = {
      container: () => new Stub(),
      graphics: () => new Stub(),
      text: () => new Stub(),
      rectangle: () => new Stub(),
    };
    scale = { width: 800, height: 600, on: () => undefined, off: () => undefined };
    input = {
      keyboard: { on: () => undefined, off: () => undefined },
      mouse: { disableContextMenu: () => undefined },
      on: () => undefined,
      off: () => undefined,
    };
    cameras = { main: { setBackgroundColor: () => undefined } };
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
import { shipSimulatorGame } from "./index";
import type { ShipSimulatorScene } from "./scene";

function mount(): { shell: GameShell; scene: ShipSimulatorScene } {
  const shell = new GameShell({
    title: shipSimulatorGame.meta.name,
    chips: shipSimulatorGame.meta.hud?.map((chip) => ({
      key: chip.key,
      label: chip.label,
      value: chip.initial,
    })),
    pad: shipSimulatorGame.meta.pad ?? null,
  });
  const game = shipSimulatorGame.create({ shell });
  const scene = game.scenes[0] as ShipSimulatorScene;
  scene.create();
  return { shell, scene };
}

describe("ship-simulator scene", () => {
  beforeEach(() => localStorage.clear());

  it("marks the game as pixel art and renders the sea scene", () => {
    expect(shipSimulatorGame.meta.pixelArt).toBe(true);
    const { shell, scene } = mount();
    for (let i = 0; i < 30; i += 1) scene.update(i * 16, 16);
    expect(shell.root.querySelector("[data-shell-stage]")).not.toBeNull();
    expect(shell.root.querySelector("[data-control='left']")).not.toBeNull();
    shell.destroy();
  });

  it("restarts and pauses without changing the run rules", () => {
    const { shell, scene } = mount();
    scene.restartLevel();
    scene.setPaused(true);
    scene.setPaused(false);
    for (let i = 0; i < 5; i += 1) scene.update(i * 16, 16);
    expect(shell.root.querySelector("[data-shell-stage]")).not.toBeNull();
    shell.destroy();
  });
});
