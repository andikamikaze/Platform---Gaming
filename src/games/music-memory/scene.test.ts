// @vitest-environment happy-dom
import { describe, expect, it, vi } from "vitest";

// happy-dom has no canvas, so Phaser is replaced by tiny drawing stubs. This
// exercises the scene's create/layout/render/playback/restart code paths.
vi.mock("phaser", () => {
  class Graphics {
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
    setFontSize(): this {
      return this;
    }
    setVisible(): this {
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
    input = null;
    setInteractive(): this {
      return this;
    }
    on(): this {
      return this;
    }
    setScale(): this {
      return this;
    }
    setOrigin(): this {
      return this;
    }
    destroy(): void {}
  }

  class Container {
    constructor(_x?: number, _y?: number, _children?: unknown[]) {}
    setPosition(): this {
      return this;
    }
  }

  class Scene {
    add = {
      graphics: () => new Graphics(),
      tileSprite: () => new TileSprite(),
      text: () => new Text(),
      rectangle: () => new Rectangle(),
      container: () => new Container(),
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
import { musicMemoryGame } from "./index";
import type { MusicMemoryScene } from "./scene";

function makeShell(): GameShell {
  return new GameShell({
    title: musicMemoryGame.meta.name,
    chips: musicMemoryGame.meta.hud?.map((chip) => ({
      key: chip.key,
      label: chip.label,
      value: chip.initial,
    })),
    pad: musicMemoryGame.meta.pad ?? null,
  });
}

describe("music-memory scene", () => {
  it("creates, runs a cue, toggles cheats and restarts without a canvas", () => {
    expect(musicMemoryGame.meta.pixelArt).toBe(true);
    const shell = makeShell();
    const game = musicMemoryGame.create({ shell });
    const scene = game.scenes[0] as MusicMemoryScene | undefined;
    expect(scene).toBeDefined();
    if (!scene) return;

    scene.create();
    scene.update(0, 16);
    // Start delay, the whole cue, then the hand-off to the player.
    for (let step = 0; step < 40; step += 1) scene.update(0, 100);

    scene.toggleCheat("hint");
    expect(scene.isCheatOn("hint")).toBe(true);
    scene.toggleCheat("hint");
    expect(scene.isCheatOn("hint")).toBe(false);
    scene.toggleCheat("slow");
    scene.toggleCheat("noFail");

    // Win path opens the result dialog; restart closes it and re-arms the cue.
    scene.skipLevelCheat();
    scene.restartLevel();
    scene.newGame();
    for (let step = 0; step < 8; step += 1) scene.update(0, 100);

    scene.setPaused(true);
    scene.setPaused(false);
    scene.update(0, 16);

    game.destroy();
    shell.destroy();
  });
});
