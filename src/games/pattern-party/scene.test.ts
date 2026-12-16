// @vitest-environment happy-dom
import { describe, expect, it, vi } from "vitest";

// happy-dom has no canvas, so Phaser is replaced by tiny drawing stubs. This
// exercises the scene's create/layout/render/reveal/restart code paths.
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
    tweens = { add: () => ({ stop: () => undefined }), killTweensOf: () => undefined };
    time = { delayedCall: () => ({ remove: () => undefined }) };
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
import { patternPartyGame } from "./index";
import type { PatternPartyScene } from "./scene";
import type { PatternPartySession } from "./session";

function makeShell(): GameShell {
  return new GameShell({
    title: patternPartyGame.meta.name,
    chips: patternPartyGame.meta.hud?.map((chip) => ({
      key: chip.key,
      label: chip.label,
      value: chip.initial,
    })),
    pad: patternPartyGame.meta.pad ?? null,
  });
}

describe("pattern-party scene", () => {
  it("creates, renders, reveals and restarts without a canvas", () => {
    expect(patternPartyGame.meta.pixelArt).toBe(true);
    const shell = makeShell();
    const game = patternPartyGame.create({ shell });
    const scene = game.scenes[0] as PatternPartyScene | undefined;
    expect(scene).toBeDefined();
    if (!scene) return;

    scene.create();
    scene.update(0, 16);
    // Two blink steps: the question well toggles without a canvas.
    for (let step = 0; step < 4; step += 1) scene.update(0, 250);

    scene.toggleCheat("hint");
    expect(scene.isCheatOn("hint")).toBe(true);
    scene.toggleCheat("hint");
    expect(scene.isCheatOn("hint")).toBe(false);
    scene.toggleCheat("fifty");
    scene.toggleCheat("fifty");
    scene.addPointCheat();

    // Reveal path: correct pick draws the green answer and fires confetti.
    const session = (scene as unknown as { session: PatternPartySession }).session;
    session.pick(session.level.answerIdx);
    scene.update(0, 16);

    scene.restartLevel();
    scene.setPaused(true);
    scene.setPaused(false);
    scene.update(0, 16);

    game.destroy();
    shell.destroy();
  });
});
