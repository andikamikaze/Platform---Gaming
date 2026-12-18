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
import { nusantaraRpgGame } from "./index";
import type { NusantaraScene } from "./scene";

function mount(): { shell: GameShell; scene: NusantaraScene } {
  const shell = new GameShell({
    title: nusantaraRpgGame.meta.name,
    chips: nusantaraRpgGame.meta.hud?.map((chip) => ({ key: chip.key, label: chip.label, value: chip.initial })),
    pad: nusantaraRpgGame.meta.pad ?? null,
  });
  const game = nusantaraRpgGame.create({ shell });
  const scene = game.scenes[0] as NusantaraScene;
  scene.create();
  return { shell, scene };
}

describe("nusantara-rpg scene", () => {
  beforeEach(() => localStorage.clear());

  it("mounts with pixel art and pixel rpg", () => {
    const { shell, scene } = mount();
    expect(nusantaraRpgGame.meta.pixelArt).toBe(true);
    scene.update(0, 16);
    expect(shell.root.querySelector("[data-shell-stage]")).not.toBeNull();
    shell.destroy();
  });

  it("restart resets the night", () => {
    const { shell, scene } = mount();
    scene.restartLevel();
    expect(scene.session.mode).toBe("explore");
    shell.destroy();
  });
});

