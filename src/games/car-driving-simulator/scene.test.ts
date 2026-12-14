// @vitest-environment happy-dom
import { beforeEach, describe, expect, it, vi } from "vitest";

// happy-dom has no canvas, so Phaser is replaced by minimal drawing stubs.
// This exercises the scene mount, layout, render and dashboard code paths.
vi.mock("phaser", () => {
  class Graphics {
    clear(): this { return this; }
    setVisible(): this { return this; }
    fillStyle(): this { return this; }
    fillRect(): this { return this; }
    lineStyle(): this { return this; }
    lineBetween(): this { return this; }
  }

  class Text {
    width = 120;
    height = 16;
    setOrigin(): this { return this; }
    setVisible(): this { return this; }
    setText(): this { return this; }
    setPosition(): this { return this; }
    setColor(): this { return this; }
    setAlign(): this { return this; }
  }

  class Rectangle {
    setVisible(): this { return this; }
  }

  class Container {
    add(): this { return this; }
    setPosition(): this { return this; }
    setScale(): this { return this; }
  }

  class Scene {
    add = {
      graphics: () => new Graphics(),
      text: () => new Text(),
      rectangle: () => new Rectangle(),
      container: () => new Container(),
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
import { carDrivingSimulatorGame } from "./index";
import type { CarDrivingScene } from "./scene";

function mount(): { shell: GameShell; scene: CarDrivingScene } {
  const shell = new GameShell({
    title: carDrivingSimulatorGame.meta.name,
    chips: carDrivingSimulatorGame.meta.hud?.map((chip) => ({
      key: chip.key,
      label: chip.label,
      value: chip.initial,
    })),
    pad: carDrivingSimulatorGame.meta.pad ?? null,
  });
  const game = carDrivingSimulatorGame.create({ shell });
  const scene = game.scenes[0] as CarDrivingScene;
  scene.create();
  return { shell, scene };
}

function press(scene: CarDrivingScene, code: string): void {
  const handler = scene as unknown as { handleKeyDown(event: KeyboardEvent): void };
  handler.handleKeyDown(new KeyboardEvent("keydown", { code }));
}

function tick(scene: CarDrivingScene, frames: number): void {
  for (let i = 0; i < frames; i += 1) scene.update(i * 16, 16);
}

describe("car-driving-simulator scene", () => {
  beforeEach(() => localStorage.clear());

  it("mounts, shows the ready dialog and starts a run", () => {
    const { shell, scene } = mount();
    tick(scene, 2);
    press(scene, "Space");
    tick(scene, 90);
    const session = (scene as unknown as { session: { phase: string } }).session;
    expect(session.phase).toBe("running");
    shell.destroy();
  });

  it("opens help and restarts the level", () => {
    const { shell, scene } = mount();
    press(scene, "KeyH");
    expect(shell.isDialogOpen("help")).toBe(true);
    press(scene, "KeyR");
    tick(scene, 2);
    expect(shell.isDialogOpen("help")).toBe(false);
    shell.destroy();
  });

  it("navigates levels and toggles the touch pad", () => {
    const { shell, scene } = mount();
    press(scene, "BracketRight");
    tick(scene, 2);
    press(scene, "KeyB");
    tick(scene, 2);
    shell.destroy();
  });
});
