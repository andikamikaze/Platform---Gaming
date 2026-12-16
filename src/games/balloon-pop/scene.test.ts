// @vitest-environment happy-dom
import { describe, expect, it, vi } from "vitest";

// happy-dom has no canvas, so Phaser is replaced by tiny drawing stubs. This
// exercises the scene's create/layout/render/hint/cheat/restart code paths.
vi.mock("phaser", () => {
  class Node {
    x = 0;
    y = 0;
    add(..._args: unknown[]): this {
      return this;
    }
    setMask(..._args: unknown[]): this {
      return this;
    }
    setOrigin(..._args: unknown[]): this {
      return this;
    }
    setPosition(x = 0, y = 0): this {
      this.x = x;
      this.y = y;
      return this;
    }
    setScale(..._args: unknown[]): this {
      return this;
    }
    setAlpha(..._args: unknown[]): this {
      return this;
    }
    setVisible(..._args: unknown[]): this {
      return this;
    }
    setText(..._args: unknown[]): this {
      return this;
    }
    setStyle(..._args: unknown[]): this {
      return this;
    }
    setColor(..._args: unknown[]): this {
      return this;
    }
    setStroke(..._args: unknown[]): this {
      return this;
    }
    setInteractive(..._args: unknown[]): this {
      return this;
    }
    on(..._args: unknown[]): this {
      return this;
    }
    clear(): this {
      return this;
    }
    fillStyle(..._args: unknown[]): this {
      return this;
    }
    fillRect(..._args: unknown[]): this {
      return this;
    }
    createGeometryMask(): unknown {
      return {};
    }
    destroy(): void {}
  }

  class Scene {
    add = {
      container: (..._args: unknown[]): Node => new Node(),
      graphics: (..._args: unknown[]): Node => new Node(),
      text: (..._args: unknown[]): Node => new Node(),
      zone: (..._args: unknown[]): Node => new Node(),
    };
    make = {
      graphics: (..._args: unknown[]): Node => new Node(),
    };
    tweens = {
      add: (..._args: unknown[]): { stop: () => void } => ({ stop: () => undefined }),
      killTweensOf: (..._args: unknown[]): void => undefined,
    };
    time = {
      delayedCall: (..._args: unknown[]): { remove: () => void } => ({ remove: () => undefined }),
    };
    scale = {
      width: 900,
      height: 640,
      on: (..._args: unknown[]): void => undefined,
      off: (..._args: unknown[]): void => undefined,
    };
    input = {
      keyboard: {
        on: (..._args: unknown[]): void => undefined,
        off: (..._args: unknown[]): void => undefined,
      },
    };
    cameras = {
      main: {
        setBackgroundColor: (..._args: unknown[]): void => undefined,
        shake: (..._args: unknown[]): void => undefined,
      },
    };
    events = { once: (..._args: unknown[]): void => undefined };
    scene = { pause: (): void => undefined, resume: (): void => undefined };

    constructor(_key?: string) {}
  }

  class Circle {
    static Contains(): boolean {
      return false;
    }
  }

  return {
    default: {
      Scene,
      Scenes: { Events: { SHUTDOWN: "shutdown" } },
      Geom: { Circle },
    },
  };
});

import { GameShell } from "../../shell/GameShell";
import { balloonPopGame } from "./index";
import type { BalloonPopScene } from "./scene";

function makeShell(): GameShell {
  return new GameShell({
    title: balloonPopGame.meta.name,
    chips: balloonPopGame.meta.hud?.map((chip) => ({
      key: chip.key,
      label: chip.label,
      value: chip.initial,
    })),
    pad: balloonPopGame.meta.pad ?? null,
  });
}

describe("balloon-pop scene", () => {
  it("creates, renders, hints, toggles assists and restarts without a canvas", () => {
    expect(balloonPopGame.meta.pixelArt).toBe(true);
    const shell = makeShell();
    const game = balloonPopGame.create({ shell });
    shell.hideDialog("help");
    const scene = game.scenes[0] as BalloonPopScene | undefined;
    expect(scene).toBeDefined();
    if (!scene) return;

    scene.create();
    scene.update(0, 16);
    scene.update(0, 100);

    scene.hint();
    scene.toggleReveal();
    scene.update(0, 100);
    scene.toggleReveal();

    scene.toggleAuto();
    for (let step = 0; step < 12; step += 1) scene.update(0, 100);
    scene.toggleAuto();

    scene.toggleShield();
    scene.cheatScore();
    scene.cheatLife();
    scene.cheatTime();

    scene.restartLevel();
    scene.nextLevel();
    scene.setPaused(true);
    scene.setPaused(false);
    scene.update(0, 16);

    game.destroy();
    shell.destroy();
  });
});
