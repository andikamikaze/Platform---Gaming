// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

/*
 * happy-dom has no canvas, so Phaser is replaced by tiny drawing stubs. This
 * exercises the scene's create/layout/render/swipe/keyboard/cheat code paths.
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
    setPosition(): this {
      return this;
    }
    destroy(): this {
      return this;
    }
  }

  class Container {
    setPosition(): this {
      return this;
    }
    setX(): this {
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
    setVisible(visible: boolean): this {
      this.visible = visible;
      return this;
    }
    setDepth(): this {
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

  class Rectangle {
    setSize(): this {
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
      on: () => undefined,
      off: () => undefined,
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
      Geom: { Rectangle },
      Math: {
        Clamp: (value: number, min: number, max: number) => Math.max(min, Math.min(max, value)),
      },
    },
  };
});

import type { GameShell } from "../../shell/GameShell";
import { wordFinderGame } from "./index";
import { WordFinderScene } from "./scene";

interface SceneInternals {
  onLetterDown(index: number): void;
  onPointerMove(pointer: { x: number; y: number }): void;
  onPointerUp(): void;
  letterAt(x: number, y: number): number | null;
  wheelPositions: Array<{ x: number; y: number }>;
}

function memoryStorage() {
  const data = new Map<string, string>();
  return {
    get length() {
      return data.size;
    },
    clear: () => data.clear(),
    getItem: (key: string) => data.get(key) ?? null,
    key: (index: number) => [...data.keys()][index] ?? null,
    removeItem: (key: string) => {
      data.delete(key);
    },
    setItem: (key: string, value: string) => {
      data.set(key, value);
    },
  };
}

describe("word-finder scene", () => {
  beforeEach(() => {
    vi.stubGlobal("localStorage", memoryStorage());
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("creates, swipes, types, hints, cheats and restarts without a canvas", () => {
    expect(wordFinderGame.meta.pixelArt).toBe(true);

    const shell = {
      consumePress: () => false,
      isPaused: () => false,
      isDialogOpen: () => false,
      setChip: () => undefined,
      hideDialog: () => undefined,
      showDialog: () => undefined,
    } as unknown as GameShell;

    const scene = new WordFinderScene(shell, {
      onHelp: () => undefined,
      onCheats: () => undefined,
      onMenu: () => undefined,
      onLevels: () => undefined,
    });
    const internals = scene as unknown as SceneInternals;
    scene.state.setVibration(false);

    scene.create();
    scene.update();

    // Level 1 wheel is "anp"; swipe N -> A -> P through the pointer path.
    const idx = (letter: string) => scene.state.wheel.indexOf(letter);
    const na = idx("n");
    const ap = idx("a");
    const pp = idx("p");
    expect([na, ap, pp]).not.toContain(-1);
    expect(internals.letterAt(internals.wheelPositions[ap]?.x ?? 0, internals.wheelPositions[ap]?.y ?? 0)).toBe(ap);

    internals.onLetterDown(na);
    internals.onPointerMove(internals.wheelPositions[ap] as { x: number; y: number });
    internals.onPointerMove(internals.wheelPositions[pp] as { x: number; y: number });
    expect(scene.state.selectionWord()).toBe("NAP");
    internals.onPointerUp();
    expect(scene.state.found.has("NAP")).toBe(true);
    expect(scene.state.selection.length).toBe(0);

    scene.shuffle();
    scene.grantCoins(200);
    scene.hintLetter();
    expect(scene.state.hints).toBeGreaterThan(0);

    // Type the remaining target with the keyboard capture path, then submit.
    for (const letter of "PAN") {
      window.dispatchEvent(
        new window.KeyboardEvent("keydown", { key: letter.toLowerCase(), bubbles: true }),
      );
    }
    expect(scene.state.selectionWord()).toBe("PAN");
    scene.submitSelection();
    expect(scene.state.found.has("PAN")).toBe(true);

    scene.restartLevel();
    scene.hintWord();
    scene.solveCheat();
    expect(scene.state.over).toBe(true);

    scene.nextLevel();
    scene.replayLevel();
    scene.goToLevel(1);
    scene.setPaused(true);
    scene.setPaused(false);
    scene.update();
    scene.dispose();
  });
});
