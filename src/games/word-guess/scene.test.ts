// @vitest-environment happy-dom
import { describe, expect, it, vi } from "vitest";

// happy-dom has no canvas, so Phaser is replaced by tiny drawing stubs. This
// exercises the scene's create/layout/render/input paths at both breakpoints.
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

  class Container {
    setPosition(): this {
      return this;
    }
    setVisible(): this {
      return this;
    }
  }

  class Text {
    height = 14;
    text: string;
    constructor(content = "") {
      this.text = content;
    }
    setOrigin(): this {
      return this;
    }
    setPosition(): this {
      return this;
    }
    setText(value: string): this {
      this.text = value;
      return this;
    }
    setColor(): this {
      return this;
    }
    setFontSize(): this {
      return this;
    }
    setFontFamily(): this {
      return this;
    }
    setFontStyle(): this {
      return this;
    }
    setWordWrapWidth(): this {
      return this;
    }
    setVisible(): this {
      return this;
    }
    destroy(): this {
      return this;
    }
  }

  class Zone {
    input: { enabled: boolean; hitArea: unknown } | null = { enabled: true, hitArea: null };
    readonly handlers = new Map<string, () => void>();
    setInteractive(): this {
      return this;
    }
    setSize(): this {
      return this;
    }
    on(event: string, handler: () => void): this {
      this.handlers.set(event, handler);
      return this;
    }
    press(): void {
      this.handlers.get("pointerdown")?.();
    }
  }

  class TileSprite {
    setOrigin(): this {
      return this;
    }
    setSize(): this {
      return this;
    }
  }

  class Scene {
    add = {
      graphics: () => new Graphics(),
      text: (_x: number, _y: number, content: string) => new Text(content),
      zone: () => new Zone(),
      container: () => new Container(),
      tileSprite: () => new TileSprite(),
    };
    textures = { exists: () => true };
    scale = { width: 900, height: 640, on: () => undefined, off: () => undefined };
    cameras = { main: { setBackgroundColor: () => undefined } };
    events = { once: () => undefined };
    constructor(_key?: unknown) {}
  }

  return {
    default: {
      Scene,
      Scenes: { Events: { SHUTDOWN: "shutdown" } },
      Geom: { Rectangle: class {} },
    },
  };
});

import { GameShell } from "../../shell/GameShell";
import { wordGuessGame } from "./index";
import type { WordGuessScene } from "./scene";
import type { WordGuessState } from "./session";

function stateWith(overrides: Partial<WordGuessState> = {}): WordGuessState {
  return {
    phase: "playing",
    levelNum: 1,
    word: { word: "MOON", hint: "Earth's night light", category: "space", attempts: 6 },
    guessed: [],
    wrongs: [],
    score: 0,
    last: null,
    notice: null,
    between: null,
    cheatsUsed: false,
    ...overrides,
  };
}

interface KeyNodeShape {
  letter: string;
  zone: { press(): void };
}

describe("word-guess scene", () => {
  it("creates, renders every gallows stage, stamps hit/miss keys and taps letters", () => {
    expect(wordGuessGame.meta.pixelArt).toBe(true);
    expect(wordGuessGame.meta.pad?.actions?.map((action) => action.label)).toEqual(["Hint", "Restart"]);

    const shell = new GameShell({
      title: wordGuessGame.meta.name,
      chips: wordGuessGame.meta.hud?.map((chip) => ({ key: chip.key, label: chip.label, value: chip.initial })),
      pad: wordGuessGame.meta.pad ?? null,
    });
    const game = wordGuessGame.create({ shell });
    const scene = game.scenes[0] as WordGuessScene | undefined;
    expect(scene).toBeDefined();
    if (!scene) return;

    scene.create();
    const internals = scene as unknown as {
      view: WordGuessState | null;
      keyNodes: KeyNodeShape[];
      scale: { width: number; height: number };
    };

    // Every miss count draws the next figure stage without throwing.
    const missPool = ["Z", "X", "Q", "J", "V", "K"];
    for (let misses = 0; misses <= 6; misses += 1) {
      scene.sync(stateWith({ wrongs: missPool.slice(0, misses) }), { paused: false });
      expect(internals.view?.wrongs).toHaveLength(misses);
    }

    // A hit key and a miss key both render; tapping a fresh letter forwards it.
    scene.sync(
      stateWith({ guessed: ["O"], wrongs: ["Z"], last: { letter: "O", hit: true, count: 2 } }),
      { paused: false },
    );
    const keyFor = (letter: string) => internals.keyNodes.find((node) => node.letter === letter);
    // Tapping an already-used hit never reaches the session.
    keyFor("O")?.zone.press();
    expect(internals.view?.guessed).toEqual(["O"]);

    // The first-run help dialog blocks guesses until dismissed.
    shell.hideDialog("help");
    keyFor("M")?.zone.press();
    expect(internals.view?.guessed).toContain("M");

    // The session now owns the view, so its used letter is guarded too.
    keyFor("M")?.zone.press();
    expect(internals.view?.guessed).toEqual(["M"]);

    // Fail reveal, solved reveal and pause states render.
    scene.sync(
      stateWith({
        phase: "between",
        wrongs: missPool,
        between: { type: "fail", word: "MOON" },
      }),
      { paused: false },
    );
    scene.sync(
      stateWith({
        phase: "between",
        guessed: ["M", "O", "N"],
        between: { type: "solved", word: "MOON", bonus: 2 },
      }),
      { paused: true },
    );
    scene.setPaused(false);
    scene.setPaused(true);
    scene.setPaused(false);

    // Narrow breakpoint relayouts with the other word length.
    internals.scale.width = 360;
    internals.scale.height = 740;
    scene.sync(
      stateWith({ word: { word: "PLANET", hint: "World", category: "place", attempts: 6 } }),
      { paused: false },
    );
    expect(internals.view?.word.word).toBe("PLANET");

    scene.sync(null, { paused: false });
    game.destroy();
    shell.destroy();
  });
});
