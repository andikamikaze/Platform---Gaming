// @vitest-environment happy-dom
import { describe, expect, it, vi } from "vitest";

// happy-dom has no canvas, so Phaser is replaced by tiny drawing stubs. This
// exercises the scene's create/layout/render/hint/cheat/restart code paths.
vi.mock("phaser", () => {
  class Graphics {
    destroy(): void {}
    clear(): this {
      return this;
    }
    fillStyle(): this {
      return this;
    }
    fillRect(): this {
      return this;
    }
  }

  class TileSprite {
    setOrigin(): this {
      return this;
    }
    setPosition(): this {
      return this;
    }
    setSize(): this {
      return this;
    }
  }

  class Text {
    destroy(): void {}
    setOrigin(): this {
      return this;
    }
    setPosition(): this {
      return this;
    }
    setText(): this {
      return this;
    }
    setColor(): this {
      return this;
    }
    setAlpha(): this {
      return this;
    }
    setWordWrapWidth(): this {
      return this;
    }
  }

  class Rectangle {
    destroy(): void {}
    setInteractive(): this {
      return this;
    }
    disableInteractive(): this {
      return this;
    }
    on(): this {
      return this;
    }
  }

  class Scene {
    add = {
      graphics: () => new Graphics(),
      tileSprite: () => new TileSprite(),
      text: () => new Text(),
      rectangle: () => new Rectangle(),
    };
    textures = {
      exists: () => false,
      createCanvas: () => ({
        context: { fillStyle: "", fillRect: () => undefined },
        refresh: () => undefined,
      }),
    };
    scale = { width: 900, height: 640, on: () => undefined, off: () => undefined };
    input = {
      on: () => undefined,
      off: () => undefined,
      keyboard: { on: () => undefined, off: () => undefined },
    };
    cameras = { main: { setBackgroundColor: () => undefined } };
    events = { once: () => undefined };
    scene = { pause: () => undefined, resume: () => undefined };

    constructor(_key?: string) {}
  }

  return {
    default: {
      Scene,
      Scenes: { Events: { SHUTDOWN: "shutdown" } },
    },
  };
});

import { GameShell } from "../../shell/GameShell";
import { ANIMAL_PIXELS } from "./art";
import { countingFarmGame } from "./index";
import { KINDS } from "./logic";
import type { CountingFarmScene } from "./scene";

function makeShell(): GameShell {
  return new GameShell({
    title: countingFarmGame.meta.name,
    chips: countingFarmGame.meta.hud?.map((chip) => ({
      key: chip.key,
      label: chip.label,
      value: chip.initial,
    })),
    pad: countingFarmGame.meta.pad ?? null,
  });
}

describe("counting-farm scene", () => {
  it("keeps every animal sprite on the grid with a complete palette", () => {
    for (const kind of KINDS) {
      const sprite = ANIMAL_PIXELS[kind];
      expect(sprite.rows).toHaveLength(14);
      for (const row of sprite.rows) {
        expect(row).toHaveLength(16);
        for (const ch of row) {
          if (ch === ".") continue;
          expect(sprite.palette[ch], `${kind} uses undefined palette key ${ch}`).toBeTypeOf("number");
        }
      }
    }
  });

  it("creates, renders, hints, cheats and restarts without a canvas", () => {
    expect(countingFarmGame.meta.pixelArt).toBe(true);
    const shell = makeShell();
    const game = countingFarmGame.create({ shell });
    const scene = game.scenes[0] as CountingFarmScene | undefined;
    expect(scene).toBeDefined();
    if (!scene) return;

    scene.create();
    scene.update(0, 16);

    scene.hint();
    expect(scene.isRevealOn()).toBe(false);
    scene.toggleRevealCheat();
    expect(scene.isRevealOn()).toBe(true);
    scene.toggleRevealCheat();
    expect(scene.isRevealOn()).toBe(false);

    scene.fiftyCheat();
    scene.addStarCheat();
    scene.skipCheat();
    for (let step = 0; step < 6; step += 1) scene.update(0, 250);

    scene.restartLevel();
    scene.setPaused(true);
    scene.setPaused(false);
    scene.update(0, 16);

    game.destroy();
    shell.destroy();
  });
});
