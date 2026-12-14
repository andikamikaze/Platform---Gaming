// @vitest-environment happy-dom
import { beforeEach, describe, expect, it, vi } from "vitest";

// happy-dom has no canvas, so Phaser is replaced by tiny drawing stubs. This
// exercises the scene's mount, layout, render and dialog code paths without a
// renderer, covering the #/play/reflex-race wiring.
vi.mock("phaser", () => {
  class Stub {
    active = true;
    x = 0;
    y = 0;
    width = 0;
    clear(): this { return this; }
    fillStyle(): this { return this; }
    fillRect(): this { return this; }
    lineStyle(): this { return this; }
    fillRoundedRect(): this { return this; }
    strokeRoundedRect(): this { return this; }
    fillCircle(): this { return this; }
    strokeCircle(): this { return this; }
    fillTriangle(): this { return this; }
    strokeTriangle(): this { return this; }
    fillPoints(): this { return this; }
    strokePoints(): this { return this; }
    setOrigin(): this { return this; }
    setStrokeStyle(): this { return this; }
    setInteractive(): this { return this; }
    on(): this { return this; }
    setSize(): this { return this; }
    setFillStyle(): this { return this; }
    setText(): this { return this; }
    setColor(): this { return this; }
    setVisible(): this { return this; }
    setPosition(): this { return this; }
    setScale(): this { return this; }
    setX(): this { return this; }
    add(): this { return this; }
    removeAll(): this { return this; }
    destroy(): void { this.active = false; }
  }

  class Vector2 {
    constructor(
      public x: number,
      public y: number,
    ) {}
  }

  class CanvasTexture {
    context = { fillStyle: "", fillRect: () => undefined };
    constructor(public key: string) {}
    refresh(): void {}
  }

  class Scene {
    add = {
      container: () => new Stub(),
      rectangle: () => new Stub(),
      graphics: () => new Stub(),
      text: () => new Stub(),
      tileSprite: () => new Stub(),
    };
    textures = {
      exists: () => false,
      createCanvas: (key: string) => new CanvasTexture(key),
    };
    tweens = { add: () => ({}) };
    time = { delayedCall: () => ({ remove: () => undefined }) };
    scale = { width: 800, height: 600, on: () => undefined, off: () => undefined };
    input = { keyboard: { on: () => undefined, off: () => undefined } };
    cameras = { main: { setBackgroundColor: () => undefined } };
    events = { once: () => undefined };
    scene = { pause: () => undefined, resume: () => undefined, isActive: () => true, isPaused: () => false };

    constructor(public key: string) {}
  }

  return {
    default: {
      Scene,
      Math: { Vector2 },
      Scenes: { Events: { SHUTDOWN: "shutdown" } },
    },
  };
});

import { GameShell } from "../../shell/GameShell";
import { reflexRaceGame } from "./index";
import type { ReflexRaceScene } from "./scene";

function mount(): { shell: GameShell; scene: ReflexRaceScene } {
  const shell = new GameShell({
    title: reflexRaceGame.meta.name,
    chips: reflexRaceGame.meta.hud?.map((chip) => ({
      key: chip.key,
      label: chip.label,
      value: chip.initial,
    })),
    pad: reflexRaceGame.meta.pad ?? null,
  });
  const game = reflexRaceGame.create({ shell });
  const scene = game.scenes[0] as ReflexRaceScene;
  scene.create();
  return { shell, scene };
}

function tick(scene: ReflexRaceScene, frames: number, delta = 100): void {
  for (let frame = 0; frame < frames; frame += 1) scene.update(frame * delta, delta);
}

describe("reflex-race scene", () => {
  beforeEach(() => localStorage.clear());

  it("mounts, opens the first-run guide and renders a round", () => {
    const { shell, scene } = mount();
    expect(shell.isDialogOpen("help")).toBe(true);
    expect(shell.root.querySelector("[data-shell-stage]")).not.toBeNull();
    shell.hideDialog("help");
    tick(scene, 10);
    expect(shell.isDialogOpen("help")).toBe(false);
    shell.destroy();
  });

  it("opens levels, toggles cheats and restarts", () => {
    const { shell, scene } = mount();
    shell.hideDialog("help");
    scene.openLevels();
    expect(shell.isDialogOpen("levels")).toBe(true);
    shell.hideDialog("levels");
    expect(scene.toggleCheat("reveal")).toBe(true);
    expect(scene.cheatEnabled("reveal")).toBe(true);
    scene.restartMatch();
    scene.setPaused(true);
    scene.setPaused(false);
    tick(scene, 5);
    shell.destroy();
  });

  it("keeps running through the round and gap ticks", () => {
    const { shell, scene } = mount();
    shell.hideDialog("help");
    tick(scene, 120, 100);
    expect(shell.root.querySelector("[data-shell-stage]")).not.toBeNull();
    shell.destroy();
  });
});
