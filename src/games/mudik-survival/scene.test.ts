// @vitest-environment happy-dom
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("phaser", () => {
  class Stub {
    clear(): this { return this; }
    fillStyle(): this { return this; }
    fillRect(): this { return this; }
    fillCircle(): this { return this; }
    lineStyle(): this { return this; }
    strokeRect(): this { return this; }
    setOrigin(): this { return this; }
    setDepth(): this { return this; }
    setAlpha(): this { return this; }
    setScale(): this { return this; }
    setInteractive(): this { return this; }
    on(): this { return this; }
    add(): this { return this; }
    destroy(): this { return this; }
    setPosition(): this { return this; }
    setText(): this { return this; }
  }
  class Scene {
    add = {
      graphics: () => new Stub(),
      text: () => new Stub(),
      container: () => new Stub(),
      zone: () => new Stub(),
      tileSprite: () => new Stub(),
    };
    scale = { width: 960, height: 540, on: () => undefined, off: () => undefined };
    input = { keyboard: { on: () => undefined, off: () => undefined }, on: () => undefined, off: () => undefined };
    cameras = { main: { setBackgroundColor: () => undefined } };
    events = { once: () => undefined };
    scene = { pause: () => undefined, resume: () => undefined };
    time = { delayedCall: () => ({ remove: () => undefined }) };
  }
  return { default: { Scene, Scenes: { Events: { SHUTDOWN: "shutdown" } } } };
});

import { GameShell } from "../../shell/GameShell";
import { mudikSurvivalGame } from "./index";
import type { MudikSurvivalScene } from "./scene";

function mount(): { shell: GameShell; scene: MudikSurvivalScene } {
  const shell = new GameShell({
    title: mudikSurvivalGame.meta.name,
    chips: mudikSurvivalGame.meta.hud?.map((chip) => ({ key: chip.key, label: chip.label, value: chip.initial })),
    pad: mudikSurvivalGame.meta.pad ?? null,
  });
  const game = mudikSurvivalGame.create({ shell });
  const scene = game.scenes[0] as MudikSurvivalScene;
  scene.create();
  return { shell, scene };
}

describe("mudik-survival scene", () => {
  beforeEach(() => localStorage.clear());

  it("mounts with pixel art and hidden info", () => {
    const { shell, scene } = mount();
    expect(mudikSurvivalGame.meta.pixelArt).toBe(true);
    scene.update(0, 16);
    expect(shell.root.querySelector("[data-shell-stage]")).not.toBeNull();
    shell.destroy();
  });

  it("restart returns to vehicle picking", () => {
    const { shell, scene } = mount();
    scene.restartLevel();
    expect(scene.session.phase).toBe("pickVehicle");
    shell.destroy();
  });
});

