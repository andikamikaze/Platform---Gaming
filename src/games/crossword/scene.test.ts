// @vitest-environment happy-dom
import { describe, expect, it, vi } from "vitest";

/*
 * happy-dom has no canvas, so Phaser is replaced by tiny drawing stubs. This
 * exercises the scene's create/layout/render/input/cheat code paths.
 */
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
    setDepth(): this {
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
    setDepth(): this {
      return this;
    }
    destroy(): this {
      return this;
    }
  }

  class Text {
    text: string;
    visible = true;
    fontSize = 0;
    height = 0;

    constructor(content = "") {
      this.text = content;
    }
    setOrigin(): this {
      return this;
    }
    setPosition(): this {
      return this;
    }
    setText(content: string): this {
      this.text = content;
      return this;
    }
    setColor(): this {
      return this;
    }
    setFontSize(size: number): this {
      this.fontSize = size;
      return this;
    }
    setWordWrapWidth(): this {
      return this;
    }
    setLineSpacing(): this {
      return this;
    }
    setVisible(visible: boolean): this {
      this.visible = visible;
      return this;
    }
    setDepth(): this {
      return this;
    }
    setInteractive(): this {
      return this;
    }
    on(): this {
      return this;
    }
    destroy(): this {
      return this;
    }
  }

  class Zone {
    input: { hitArea: { setSize: () => void }; enabled: boolean } | null = null;
    constructor() {
      this.input = { hitArea: { setSize: () => undefined }, enabled: true };
    }
    setInteractive(): this {
      return this;
    }
    on(): this {
      return this;
    }
    setSize(): this {
      return this;
    }
  }

  class TileSprite {
    setOrigin(): this {
      return this;
    }
    setSize(): this {
      return this;
    }
    setDepth(): this {
      return this;
    }
  }

  class Scene {
    add = {
      graphics: () => new Graphics(),
      text: (_x: number, _y: number, content: string) => new Text(content),
      container: () => new Container(),
      zone: () => new Zone(),
      tileSprite: () => new TileSprite(),
    };
    textures = {
      exists: () => true,
      createCanvas: () => ({
        context: { fillStyle: "", fillRect: () => undefined },
        refresh: () => undefined,
      }),
    };
    scale = { width: 900, height: 640, on: () => undefined, off: () => undefined };
    input = {
      mouse: { disableContextMenu: () => undefined },
      keyboard: {
        on: () => undefined,
        off: () => undefined,
      },
    };
    cameras = { main: { setBackgroundColor: () => undefined } };
    events = { once: () => undefined };
    time = { delayedCall: () => ({ remove: () => undefined }) };
    tweens = { add: () => ({ stop: () => undefined }) };
    scene = { pause: () => undefined, resume: () => undefined };

    constructor(_key?: string) {}
  }

  return {
    default: {
      Scene,
      Scenes: { Events: { SHUTDOWN: "shutdown" } },
      Geom: {
        Rectangle: class {
          setSize(): this {
            return this;
          }
        },
      },
    },
  };
});

import type { GameShell } from "../../shell/GameShell";
import { crosswordMiniGame } from "./index";
import { CrosswordMiniScene } from "./scene";

interface SceneInternals {
  session: {
    filled: string[];
    puzzle: { solution: (string | null)[] };
    sel: number;
    over: boolean;
  };
  pressKey(key: string): void;
  hoverKey(key: string, over: boolean): void;
  toggleKeyboard(): void;
}

describe("crossword scene", () => {
  it("creates, renders, places letters, cheats and restarts without a canvas", () => {
    expect(crosswordMiniGame.meta.pixelArt).toBe(true);

    const shell = {
      consumePress: () => false,
      isPaused: () => false,
      isDialogOpen: () => false,
      setChip: () => undefined,
      setPadsVisible: () => undefined,
      hideDialog: () => undefined,
      showDialog: () => undefined,
    } as unknown as GameShell;

    const scene = new CrosswordMiniScene(shell, {
      onHelp: () => undefined,
      onCheats: () => undefined,
    });
    const internals = scene as unknown as SceneInternals;

    scene.create();
    scene.update();

    const firstEmpty = internals.session.puzzle.solution.findIndex((cell) => cell !== null);
    expect(firstEmpty).toBeGreaterThanOrEqual(0);
    expect(internals.session.sel).toBe(firstEmpty);

    // Correct letter through the on-screen keyboard path locks in.
    const answer = internals.session.puzzle.solution[firstEmpty] ?? "A";
    internals.pressKey(answer);
    expect(internals.session.filled[firstEmpty]).toBe(answer);

    // Wrong letter on the next empty cell counts as a miss, cell stays empty.
    const nextEmpty = internals.session.puzzle.solution.findIndex(
      (cell, index) => cell !== null && !internals.session.filled[index],
    );
    expect(nextEmpty).toBeGreaterThanOrEqual(0);
    internals.session.sel = nextEmpty;
    const wrong = internals.session.puzzle.solution[nextEmpty] === "A" ? "B" : "A";
    internals.pressKey(wrong);
    expect(internals.session.filled[nextEmpty]).toBe("");

    internals.hoverKey("Q", true);
    internals.hoverKey("Q", false);
    internals.toggleKeyboard();
    internals.toggleKeyboard();

    scene.hint();
    scene.peekCheat();
    scene.revealWordCheat();
    scene.solveCheat();
    expect(internals.session.over).toBe(true);

    scene.restartLevel();
    expect(internals.session.over).toBe(false);
    scene.nextLevel();
    scene.setPaused(true);
    scene.setPaused(false);
    scene.update();
  });
});
