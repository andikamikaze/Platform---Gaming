// @vitest-environment happy-dom
import { beforeEach, describe, expect, it, vi } from "vitest";

// happy-dom has no canvas, so Phaser is replaced by minimal drawing stubs.
// This exercises the pixel-kit render paths: sky pattern, strip, cars, tree,
// hint bar, particles and progress bar.
vi.mock("phaser", () => {
  class Graphics {
    clear(): this { return this; }
    fillStyle(): this { return this; }
    fillRect(): this { return this; }
    save(): this { return this; }
    restore(): this { return this; }
    translateCanvas(): this { return this; }
    rotateCanvas(): this { return this; }
  }

  class Text {
    setOrigin(): this { return this; }
    setVisible(): this { return this; }
    setText(): this { return this; }
    setPosition(): this { return this; }
    setColor(): this { return this; }
  }

  class Container {
    x = 0;
    add(): this { return this; }
    removeAll(): this { return this; }
    setPosition(): this { return this; }
    setScale(): this { return this; }
  }

  class TileSprite {
    setOrigin(): this { return this; }
    setTexture(): this { return this; }
  }

  class Scene {
    add = {
      graphics: () => new Graphics(),
      text: () => new Text(),
      container: () => new Container(),
      tileSprite: () => new TileSprite(),
    };
    textures = {
      exists: () => false,
      createCanvas: () => ({
        context: { fillStyle: "", fillRect: () => undefined },
        refresh: () => undefined,
      }),
    };
    scale = { width: 1280, height: 720, on: () => undefined, off: () => undefined };
    input = {
      keyboard: { on: () => undefined, off: () => undefined },
      mouse: { disableContextMenu: () => undefined },
      on: () => undefined,
      off: () => undefined,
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
      Math: { DegToRad: (deg: number) => (deg * Math.PI) / 180 },
      Scenes: { Events: { SHUTDOWN: "shutdown" } },
    },
  };
});

import { GameShell } from "../../shell/GameShell";
import { dragStripGame } from "./index";
import type { DragStripScene } from "./scene";
import type { DragStripSession } from "./session";

interface SceneInternals {
  session: DragStripSession;
  handleKeyDown(event: KeyboardEvent): void;
}

function mount(): { shell: GameShell; scene: DragStripScene; session: DragStripSession } {
  const shell = new GameShell({
    title: dragStripGame.meta.name,
    chips: dragStripGame.meta.hud?.map((chip) => ({
      key: chip.key,
      label: chip.label,
      value: chip.initial,
    })),
    pad: dragStripGame.meta.pad ?? null,
  });
  const game = dragStripGame.create({ shell });
  const scene = game.scenes[0] as DragStripScene;
  scene.create();
  return { shell, scene, session: (scene as unknown as SceneInternals).session };
}

function press(scene: DragStripScene, code: string): void {
  (scene as unknown as SceneInternals).handleKeyDown(new KeyboardEvent("keydown", { code }));
}

function tick(scene: DragStripScene, frames: number, step = 16): void {
  for (let i = 0; i < frames; i += 1) scene.update(i * step, step);
}

describe("drag-strip scene", () => {
  beforeEach(() => localStorage.clear());

  it("mounts, stages, launches, shifts and reports a result", () => {
    const { shell, scene, session } = mount();
    tick(scene, 3);
    expect(session.phase).toBe("pick");
    expect(shell.isDialogOpen("vehicle")).toBe(true);

    session.pickVehicle("dragster");
    scene.restartMatch();
    expect(session.phase).toBe("stage");

    press(scene, "KeyI");
    expect(session.hintOn).toBe(true);

    press(scene, "Space");
    expect(session.phase).toBe("tree");
    tick(scene, 200);
    expect(session.clockMs).toBeGreaterThan(session.greenAt[0]);

    press(scene, "Space");
    expect(session.run[0].launched).toBe(true);

    const vehicle = session.playerVehicle;
    expect(vehicle).not.toBeNull();
    let guard = 0;
    while (!session.run[0].done && guard < 4000) {
      guard += 1;
      const run = session.run[0];
      if (vehicle && run.shifts.length < vehicle.gears - 1 && run.rpm >= vehicle.band[0]) {
        press(scene, "Space");
      }
      tick(scene, 1);
    }
    expect(session.run[0].done).toBe(true);
    expect(session.run[0].et).not.toBeNull();

    let wait = 0;
    while (session.phase !== "over" && wait < 1000) {
      tick(scene, 1);
      wait += 1;
    }
    expect(session.phase).toBe("over");
    expect(shell.isDialogOpen("result")).toBe(true);
    shell.destroy();
  });
});
