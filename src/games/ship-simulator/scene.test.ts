// @vitest-environment happy-dom
import { beforeEach, describe, expect, it, vi } from "vitest";

// happy-dom has no canvas, so Phaser is replaced by tiny drawing stubs. This
// exercises the scene's mount, layout, render and dialog wiring without a
// renderer, covering the #/play/ship-simulator path.
vi.mock("phaser", () => {
  class Stub {
    clear(): this { return this; }
    fillStyle(): this { return this; }
    fillRect(): this { return this; }
    setOrigin(): this { return this; }
    setAlpha(): this { return this; }
    setFillStyle(): this { return this; }
    setText(): this { return this; }
    setPosition(): this { return this; }
    setVisible(): this { return this; }
  }

  class Camera {
    width = 800;
    height = 600;
    zoom = 1;
    scrollX = 0;
    scrollY = 0;
    worldView = { x: 0, y: 0, right: 960, bottom: 540, width: 960, height: 540 };
    setBackgroundColor(): this { return this; }
    setBounds(): this { return this; }
    setViewport(): this { return this; }
    setZoom(value: number): this { this.zoom = value; return this; }
    setOrigin(): this { return this; }
    setScroll(): this { return this; }
    ignore(): this { return this; }
  }

  class Scene {
    add = { graphics: () => new Stub(), text: () => new Stub(), rectangle: () => new Stub() };
    scale = { width: 800, height: 600, on: () => undefined, off: () => undefined };
    input = {
      keyboard: { on: () => undefined, off: () => undefined },
      mouse: { disableContextMenu: () => undefined },
      on: () => undefined,
      off: () => undefined,
    };
    cameras = { main: new Camera(), add: () => new Camera() };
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

  it("pauses, resumes and opens help without breaking", () => {
    const { shell, scene } = mount();
    scene.setPaused(true);
    scene.setPaused(false);
    scene.toggleHelp();
    expect(shell.isDialogOpen("help")).toBe(true);
    shell.hideDialog("help");
    for (let i = 0; i < 5; i += 1) scene.update(i * 16, 16);
    expect(shell.root.querySelector("[data-shell-stage]")).not.toBeNull();
    shell.destroy();
  });
});
