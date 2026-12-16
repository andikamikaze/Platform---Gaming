// @vitest-environment happy-dom
import { describe, expect, it, vi } from "vitest";

/*
 * happy-dom has no canvas, so Phaser is replaced by tiny drawing stubs.
 * This exercises the scene's create/layout/render/input paths and covers
 * the stamped pictogram mapping used by the tiles.
 */
vi.mock("phaser", () => {
  const keyHandlers: Array<{ handler: (event: unknown) => void; context: unknown }> = [];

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
    destroy(): this {
      return this;
    }
  }

  class Text {
    content: string;
    visible = true;
    fontSize = 0;
    color = "";

    constructor(content = "") {
      this.content = content;
    }
    setOrigin(): this {
      return this;
    }
    setPosition(): this {
      return this;
    }
    setText(content: string): this {
      this.content = content;
      return this;
    }
    setColor(color: string): this {
      this.color = color;
      return this;
    }
    setFontSize(size: number): this {
      this.fontSize = size;
      return this;
    }
    setWordWrapWidth(): this {
      return this;
    }
    setVisible(visible: boolean): this {
      this.visible = visible;
      return this;
    }
  }

  class Zone {
    input: { hitArea: { setSize: () => void }; enabled: boolean } | null = null;
    constructor() {
      // A live Phaser zone would carry input; a null input exercises the
      // optional paths while still recording interactive registration.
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
      exists: () => false,
      createCanvas: () => ({
        context: { fillStyle: "", fillRect: () => undefined },
        refresh: () => undefined,
      }),
    };
    scale = { width: 900, height: 640, on: () => undefined, off: () => undefined };
    input = {
      mouse: { disableContextMenu: () => undefined },
      keyboard: {
        on: (event: string, handler: (payload: unknown) => void, context: unknown) => {
          if (event === "keydown") keyHandlers.push({ handler, context });
        },
        off: () => undefined,
        press: (key: string) => {
          for (const { handler, context } of keyHandlers) {
            handler.call(context, {
              key,
              code: key.length === 1 ? `Key${key.toUpperCase()}` : key,
              target: null,
              ctrlKey: false,
              metaKey: false,
              altKey: false,
              preventDefault: () => undefined,
              stopImmediatePropagation: () => undefined,
            });
          }
        },
      },
    };
    cameras = { main: { setBackgroundColor: () => undefined } };
    events = { once: () => undefined };
    time = { delayedCall: () => ({ remove: () => undefined }) };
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
import { PICTOGRAMS } from "./logic";
import { EmojiGuessScene, PIC_PALETTE, PIXEL_PICTOGRAMS } from "./scene";

interface FallbackText {
  content: string;
  visible: boolean;
}

interface SceneInternals {
  picNodes: Array<{ key: string; fallback: FallbackText }>;
  session: { phase: string; overKind: string | null; levelIndex: number };
  render(): void;
}

describe("emoji-guess stamped pictograms", () => {
  it("maps every pictogram token from the card data to a local stamp", () => {
    for (const key of Object.keys(PICTOGRAMS)) {
      const rows = PIXEL_PICTOGRAMS[key];
      expect(rows, key).toBeDefined();
      expect(rows && rows.length, key).toBeGreaterThanOrEqual(4);
      let filled = 0;
      for (const row of rows ?? []) {
        expect(row.length, key).toBeGreaterThanOrEqual(4);
        for (const ch of row) {
          if (ch === ".") continue;
          filled += 1;
          expect(PIC_PALETTE[ch], `${key} char ${ch}`).toBeDefined();
        }
      }
      expect(filled, key).toBeGreaterThanOrEqual(8);
    }
  });

  it("leaves unknown tokens to the text fallback", () => {
    expect(PIXEL_PICTOGRAMS["not-a-real-token"]).toBeUndefined();
    expect(PIXEL_PICTOGRAMS.sun).toBeDefined();
    expect(PIXEL_PICTOGRAMS.flower).toBeDefined();
  });
});

describe("emoji-guess scene", () => {
  it("creates, renders, types, submits, cheats and toggles without a canvas", () => {
    const shell = {
      consumePress: () => false,
      isPaused: () => false,
      isDialogOpen: () => false,
      setChip: () => undefined,
      hideDialog: () => undefined,
      showDialog: () => undefined,
    } as unknown as GameShell;
    const scene = new EmojiGuessScene(shell);
    const internals = scene as unknown as SceneInternals;

    scene.create();
    scene.update();
    expect(internals.picNodes.map((node) => node.key)).toEqual(["sun", "flower"]);
    expect(internals.picNodes[0]?.fallback.visible).toBe(false);

    const keyboard = scene.input.keyboard as unknown as { press(key: string): void };
    for (const ch of "sunflower") keyboard.press(ch);
    keyboard.press("Enter");
    expect(internals.session.phase).toBe("over");
    expect(internals.session.overKind).toBe("cleared");

    scene.restartLevel();
    expect(internals.session.phase).toBe("play");

    /* Unknown token: the tile shows a pixel text label instead of a stamp. */
    internals.picNodes[0]!.key = "mystery";
    internals.render();
    expect(internals.picNodes[0]?.fallback.content).toBe("MYSTERY");
    expect(internals.picNodes[0]?.fallback.visible).toBe(true);
    internals.picNodes[0]!.key = "sun";
    internals.render();
    expect(internals.picNodes[0]?.fallback.visible).toBe(false);

    scene.revealCheat();
    scene.freeLetterCheat();
    scene.refillTriesCheat();
    scene.solveCheat();
    expect(internals.session.phase).toBe("over");

    scene.restartLevel();
    scene.nextLevel();
    expect(internals.session.levelIndex).toBe(2);

    scene.setPaused(true);
    scene.setPaused(false);
    scene.update();
  });
});
