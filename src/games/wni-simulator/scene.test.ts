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
import { wniSimulatorGame } from "./index";
import type { WniScene } from "./scene";

function mount(): { shell: GameShell; scene: WniScene } {
  const shell = new GameShell({
    title: wniSimulatorGame.meta.name,
    chips: wniSimulatorGame.meta.hud?.map((chip) => ({ key: chip.key, label: chip.label, value: chip.initial })),
    pad: wniSimulatorGame.meta.pad ?? null,
  });
  const game = wniSimulatorGame.create({ shell });
  const scene = game.scenes[0] as WniScene;
  scene.create();
  return { shell, scene };
}

describe("wni-simulator scene", () => {
  beforeEach(() => localStorage.clear());

  it("mounts with pixel art and hidden info", () => {
    const { shell, scene } = mount();
    expect(wniSimulatorGame.meta.pixelArt).toBe(true);
    scene.update(0, 16);
    expect(shell.root.querySelector("[data-shell-stage]")).not.toBeNull();
    shell.destroy();
  });

  it("restart resets the night", () => {
    const { shell, scene } = mount();
    scene.restartLevel();
    expect(scene.session.phase).toBe("create");
    shell.destroy();
  });
});

