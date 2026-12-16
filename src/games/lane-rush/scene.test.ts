// @vitest-environment happy-dom
import { beforeEach, describe, expect, it, vi } from "vitest";

// happy-dom has no canvas, so Phaser is replaced by tiny drawing stubs. The
// Graphics stub only implements the surface the shared pixel kit uses (runs,
// rects and the canvas transform stack), so any leftover non-kit drawing call
// would throw here instead of silently passing.
const counters = vi.hoisted(() => ({ fillRect: 0, rotateCanvas: 0 }));

vi.mock("phaser", () => {
  class Stub {
    clear(): this { return this; }
    fillStyle(): this { return this; }
    fillRect(): this { counters.fillRect += 1; return this; }
    save(): this { return this; }
    restore(): this { return this; }
    translateCanvas(): this { return this; }
    rotateCanvas(): this { counters.rotateCanvas += 1; return this; }
    setOrigin(): this { return this; }
    setAlpha(): this { return this; }
    setText(): this { return this; }
    setColor(): this { return this; }
    setPosition(): this { return this; }
    setVisible(): this { return this; }
    setScale(): this { return this; }
    add(): this { return this; }
  }

  class Scene {
    add = {
      graphics: () => new Stub(),
      text: () => new Stub(),
      container: () => new Stub(),
    };
    scale = { width: 960, height: 640, on: () => undefined, off: () => undefined };
    input = {
      keyboard: { on: () => undefined, off: () => undefined },
      on: () => undefined,
      off: () => undefined,
    };
    cameras = { main: { setBackgroundColor: () => undefined } };
    events = { once: () => undefined };
    scene = { pause: () => undefined, resume: () => undefined };
    time = { now: 0, delayedCall: () => ({ remove: () => undefined }) };
  }

  return {
    default: {
      Scene,
      Scenes: { Events: { SHUTDOWN: "shutdown" } },
      Math: { DegToRad: (deg: number) => (deg * Math.PI) / 180 },
    },
  };
});

import { GameShell } from "../../shell/GameShell";
import { laneRushGame } from "./index";
import type { LaneRushScene } from "./scene";

function mount(): { shell: GameShell; scene: LaneRushScene } {
  const shell = new GameShell({
    title: laneRushGame.meta.name,
    chips: laneRushGame.meta.hud?.map((chip) => ({
      key: chip.key,
      label: chip.label,
      value: chip.initial,
    })),
    pad: laneRushGame.meta.pad ?? null,
  });
  const game = laneRushGame.create({ shell });
  const scene = game.scenes[0] as LaneRushScene;
  scene.create();
  return { shell, scene };
}

function tick(scene: LaneRushScene, frames: number): void {
  for (let i = 0; i < frames; i += 1) scene.update(i * 16, 16);
}

describe("lane-rush scene", () => {
  beforeEach(() => {
    localStorage.clear();
    counters.fillRect = 0;
    counters.rotateCanvas = 0;
  });

  it("renders the road, traffic and player car with kit drawing calls", () => {
    const { shell, scene } = mount();
    // Long enough to leave the countdown and spawn traffic rows.
    tick(scene, 240);
    expect(counters.fillRect).toBeGreaterThan(0);
    // Every car sprite is stamped under a translate/rotate transform.
    expect(counters.rotateCanvas).toBeGreaterThan(0);
    shell.destroy();
  });

  it("renders the hint overlay and the two-track duel layout", () => {
    const { shell, scene } = mount();
    scene.hint();
    tick(scene, 240);
    const before = counters.fillRect;
    tick(scene, 12);
    expect(counters.fillRect).toBeGreaterThan(before);

    scene.openGarage();
    const duel = [...shell.root.querySelectorAll("button")].find(
      (button) => button.textContent === "vs Bot",
    );
    expect(duel).toBeDefined();
    duel?.click();
    shell.hideDialog("garage");
    tick(scene, 12);

    scene.restartLevel();
    tick(scene, 12);
    shell.destroy();
  });
});
