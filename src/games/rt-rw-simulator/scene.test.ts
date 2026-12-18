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
    save(): this { return this; }
    restore(): this { return this; }
    setOrigin(): this { return this; }
    setDepth(): this { return this; }
    setAlpha(): this { return this; }
    setScale(): this { return this; }
    setVisible(): this { return this; }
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
import { rtRwSimulatorGame } from "./index";
import type { RtRwScene } from "./scene";

function mount(): { shell: GameShell; scene: RtRwScene } {
  const shell = new GameShell({
    title: rtRwSimulatorGame.meta.name,
    chips: rtRwSimulatorGame.meta.hud?.map((chip) => ({ key: chip.key, label: chip.label, value: chip.initial })),
    pad: rtRwSimulatorGame.meta.pad ?? null,
  });
  const game = rtRwSimulatorGame.create({ shell });
  const scene = game.scenes[0] as RtRwScene;
  scene.create();
  return { shell, scene };
}

describe("rt-rw-simulator scene", () => {
  beforeEach(() => localStorage.clear());

  it("mounts with pixel art and updates HUD chips", () => {
    const { shell, scene } = mount();
    expect(rtRwSimulatorGame.meta.pixelArt).toBe(true);
    scene.update(0, 16);
    expect(shell.root.querySelector("[data-shell-stage]")).not.toBeNull();
    shell.destroy();
  });

  it("restart resets the week", () => {
    const { shell, scene } = mount();
    scene.restartLevel();
    expect(scene.session.messageIndex).toBe(0);
    shell.destroy();
  });
});
