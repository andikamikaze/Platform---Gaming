// @vitest-environment happy-dom
import { beforeEach, describe, expect, it, vi } from "vitest";

// happy-dom has no canvas, so Phaser is replaced by minimal drawing stubs.
// This exercises the pixel-kit render paths: sky dither, water, banks, beams,
// nodes, info well and the result dialog.
vi.mock("phaser", () => {
  class Graphics {
    clear(): this { return this; }
    fillStyle(): this { return this; }
    fillRect(): this { return this; }
  }

  class Text {
    setOrigin(): this { return this; }
    setDepth(): this { return this; }
    setVisible(): this { return this; }
    setAlpha(): this { return this; }
    setText(): this { return this; }
    setPosition(): this { return this; }
  }

  class Scene {
    add = {
      graphics: () => new Graphics(),
      text: () => new Text(),
    };
    scale = { width: 1280, height: 720, on: () => undefined, off: () => undefined };
    input = {
      keyboard: { on: () => undefined, removeAllListeners: () => undefined },
      on: () => undefined,
    };
    cameras = { main: { setBackgroundColor: () => undefined } };
    events = { once: () => undefined };
    scene = { pause: () => undefined, resume: () => undefined };
    time = {
      delayedCall: (_delay: number, callback: () => void) => {
        callback();
        return { remove: () => undefined };
      },
    };
  }

  return {
    default: {
      Scene,
      Scenes: { Events: { SHUTDOWN: "shutdown" } },
    },
  };
});

import { GameShell } from "../../shell/GameShell";
import { bridgeConstructionSimGame } from "./index";
import type { BridgeConstructionScene } from "./scene";
import type { BridgeSession } from "./session";

interface SceneInternals {
  session: BridgeSession;
}

function mount(): { shell: GameShell; scene: BridgeConstructionScene; session: BridgeSession } {
  const shell = new GameShell({
    title: bridgeConstructionSimGame.meta.name,
    chips: bridgeConstructionSimGame.meta.hud?.map((chip) => ({
      key: chip.key,
      label: chip.label,
      value: chip.initial,
    })),
    pad: bridgeConstructionSimGame.meta.pad ?? null,
  });
  const game = bridgeConstructionSimGame.create({ shell });
  const scene = game.scenes[0] as BridgeConstructionScene;
  scene.create();
  return { shell, scene, session: (scene as unknown as SceneInternals).session };
}

describe("bridge-construction-sim scene", () => {
  beforeEach(() => localStorage.clear());

  it("renders, builds the reference truss and reports a result", () => {
    const { shell, scene, session } = mount();
    expect(session.state.phase).toBe("building");

    scene.cheatAutoBuild();
    expect(session.state.beams.length).toBeGreaterThan(0);

    const budget = session.state.budget;
    scene.cheatBudget();
    expect(session.state.budget).toBe(budget + 500);

    expect(session.test()).toBe(true);
    let guard = 0;
    while (!session.over && guard < 4000) {
      scene.update(guard * 16, 16);
      guard += 1;
    }
    expect(session.over).toBe(true);
    expect(shell.isDialogOpen("result")).toBe(true);

    shell.destroy();
  });
});
