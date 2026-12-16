// @vitest-environment happy-dom
import { describe, expect, it, vi } from "vitest";

// happy-dom has no canvas, so Phaser is replaced by tiny drawing stubs. This
// exercises the scene's create/layout/render/place/restart code paths.
vi.mock("phaser", () => {
  class Graphics {
    setDepth(): this {
      return this;
    }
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
    setDepth(): this {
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
  }

  class Rectangle {
    input = null;
    setInteractive(): this {
      return this;
    }
    on(): this {
      return this;
    }
    setPosition(): this {
      return this;
    }
    setSize(): this {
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
    tweens = { add: () => ({ stop: () => undefined }), killAll: () => undefined };
    time = { delayedCall: () => ({ remove: () => undefined }) };
    scale = { width: 900, height: 640, on: () => undefined, off: () => undefined };
    input = {
      keyboard: {
        on: () => undefined,
        off: () => undefined,
        addCapture: () => undefined,
        removeAllListeners: () => undefined,
      },
      mouse: { disableContextMenu: () => undefined },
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
      Geom: { Rectangle: class {} },
    },
  };
});

import { GameShell } from "../../shell/GameShell";
import { sudokuGame } from "./index";
import type { SudokuScene } from "./scene";
import type { SudokuSession } from "./session";

function makeShell(): GameShell {
  return new GameShell({
    title: sudokuGame.meta.name,
    chips: sudokuGame.meta.hud?.map((chip) => ({
      key: chip.key,
      label: chip.label,
      value: chip.initial,
    })),
    pad: sudokuGame.meta.pad ?? null,
  });
}

describe("sudoku scene", () => {
  it("creates, renders, places a digit and restarts without a canvas", () => {
    expect(sudokuGame.meta.pixelArt).toBe(true);
    const shell = makeShell();
    const game = sudokuGame.create({ shell });
    const scene = game.scenes[0] as SudokuScene | undefined;
    expect(scene).toBeDefined();
    if (!scene) return;

    scene.create();
    scene.update();

    const internals = scene as unknown as {
      session: SudokuSession;
      pressDigit(digit: number): void;
    };
    expect(internals.session.grid).toHaveLength(81);

    // Place the correct digit in the first empty cell.
    const index = internals.session.grid.findIndex((value) => value === 0);
    expect(index).toBeGreaterThanOrEqual(0);
    internals.session.select(index);
    const solution = internals.session.level.solution[index] ?? 0;
    internals.pressDigit(solution);
    expect(internals.session.grid[index]).toBe(solution);

    // A wrong digit is rejected and costs a mistake.
    const nextEmpty = internals.session.grid.findIndex((value) => value === 0);
    internals.session.select(nextEmpty);
    const nextSolution = internals.session.level.solution[nextEmpty] ?? 0;
    const wrong = nextSolution === 9 ? 1 : nextSolution + 1;
    internals.pressDigit(wrong);
    expect(internals.session.mistakes).toBe(1);

    scene.toggleNotes();
    expect(internals.session.notesMode).toBe(true);
    scene.toggleNotes();
    expect(internals.session.notesMode).toBe(false);

    scene.useHint();
    scene.autoNotesCheat();
    scene.resetMistakesCheat();
    scene.restartLevel();
    expect(internals.session.mistakes).toBe(0);
    scene.nextLevel();
    scene.setPaused(true);
    scene.setPaused(false);
    scene.update();

    game.destroy();
    shell.destroy();
  });
});
