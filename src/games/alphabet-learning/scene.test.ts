// @vitest-environment happy-dom
import { describe, expect, it, vi } from "vitest";

// happy-dom has no canvas, so Phaser is replaced by tiny drawing stubs. This
// exercises the scene's create/layout/render/hint/trace code paths.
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
    destroy(): void {}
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
    setScale(): this {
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
    tweens = { add: () => ({ stop: () => undefined }), killTweensOf: () => undefined };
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
import { alphabetLearningGame } from "./index";
import { levelConfig } from "./levels";
import type { AlphabetLearningScene } from "./scene";
import type { AlphabetLearningSession } from "./session";

function makeShell(): GameShell {
  return new GameShell({
    title: alphabetLearningGame.meta.name,
    chips: alphabetLearningGame.meta.hud?.map((chip) => ({
      key: chip.key,
      label: chip.label,
      value: chip.initial,
    })),
    pad: alphabetLearningGame.meta.pad ?? null,
  });
}

describe("alphabet-learning scene", () => {
  it("creates, renders, hints, skips and restarts without a canvas", () => {
    expect(alphabetLearningGame.meta.pixelArt).toBe(true);
    const shell = makeShell();
    const game = alphabetLearningGame.create({ shell });
    shell.hideDialog("help");
    const scene = game.scenes[0] as AlphabetLearningScene | undefined;
    expect(scene).toBeDefined();
    if (!scene) return;

    scene.create();
    scene.update(0, 16);

    scene.hint();
    expect(scene.isRevealOn()).toBe(false);
    scene.toggleReveal();
    expect(scene.isRevealOn()).toBe(true);
    scene.toggleReveal();
    expect(scene.isRevealOn()).toBe(false);

    scene.skipCheat();
    scene.update(0, 250);
    scene.update(0, 250);

    scene.restartLevel();
    scene.setPaused(true);
    scene.setPaused(false);
    scene.update(0, 16);

    game.destroy();
    shell.destroy();
  });

  it("builds the tracing pad for a write question and auto-passes it", () => {
    const shell = makeShell();
    const game = alphabetLearningGame.create({ shell });
    shell.hideDialog("help");
    const scene = game.scenes[0] as AlphabetLearningScene | undefined;
    expect(scene).toBeDefined();
    if (!scene) return;

    scene.create();
    const session = (scene as unknown as { session: AlphabetLearningSession }).session;

    // Jump to the first campaign level that opens on a tracing item.
    let writeLevel = 1;
    for (let index = 1; index <= 100; index += 1) {
      if (levelConfig(index).items[0]?.t === "write") {
        writeLevel = index;
        break;
      }
    }
    session.start(writeLevel);
    scene.restartLevel();
    expect(session.question.type).toBe("write");

    scene.hint();
    scene.toggleAuto();
    for (let step = 0; step < 8; step += 1) scene.update(0, 250);

    scene.restartLevel();
    scene.update(0, 16);

    game.destroy();
    shell.destroy();
  });
});
