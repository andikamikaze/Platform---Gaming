// @vitest-environment happy-dom
import { describe, expect, it, vi } from "vitest";

// happy-dom has no canvas, so Phaser is replaced by tiny drawing stubs. This
// exercises the pesta-bintang scene's create/order/board/minigame render paths
// and records every canvas text to prove the pixel-font contract holds.
vi.mock("phaser", () => {
  interface RecordedText {
    value: string;
    style: { fontSize?: string };
  }
  const texts: RecordedText[] = [];

  class Stub {
    input: { hitArea: unknown; enabled: boolean } | null = { hitArea: null, enabled: true };
    children: unknown[] = [];
    x = 0;
    y = 0;
    setDepth(): this {
      return this;
    }
    setOrigin(): this {
      return this;
    }
    setPosition(x?: number, y?: number): this {
      if (typeof x === "number") this.x = x;
      if (typeof y === "number") this.y = y;
      return this;
    }
    setScale(): this {
      return this;
    }
    setSize(): this {
      return this;
    }
    setVisible(): this {
      return this;
    }
    setColor(): this {
      return this;
    }
    setText(_value?: string): this {
      return this;
    }
    setX(x: number): this {
      this.x = x;
      return this;
    }
    setY(y: number): this {
      this.y = y;
      return this;
    }
    setInteractive(): this {
      return this;
    }
    on(): this {
      return this;
    }
    add(child: unknown): this {
      this.children.push(child);
      return this;
    }
    removeAll(): this {
      this.children = [];
      return this;
    }
    destroy(): void {}
    clear(): void {}
    fillStyle(): this {
      return this;
    }
    fillRect(): this {
      return this;
    }
  }

  class TextStub extends Stub {
    value: string;
    style: { fontSize?: string };
    constructor(_x: number, _y: number, value: string, style: { fontSize?: string }) {
      super();
      this.value = value;
      this.style = style;
      texts.push(this);
    }
    override setText(value = this.value): this {
      this.value = value;
      return this;
    }
  }

  class Rectangle {
    static Contains = (): boolean => true;
    constructor(..._args: unknown[]) {}
  }

  class Scene {
    add = {
      graphics: () => new Stub(),
      rectangle: () => new Stub(),
      text: (x: number, y: number, value: string, style: { fontSize?: string }) =>
        new TextStub(x, y, value, style),
      container: () => new Stub(),
      tileSprite: () => new Stub(),
      zone: () => new Stub(),
    };
    textures = {
      exists: () => false,
      createCanvas: () => ({
        context: { fillStyle: "", fillRect: () => undefined },
        refresh: () => undefined,
      }),
    };
    scale = { width: 800, height: 600, on: () => undefined, off: () => undefined };
    input = {
      on: () => undefined,
      off: () => undefined,
      keyboard: {
        on: () => undefined,
        off: () => undefined,
        removeAllListeners: () => undefined,
      },
    };
    cameras = { main: { setBackgroundColor: () => undefined } };
    events = { once: () => undefined };
    tweens = {
      add: () => ({ stop: () => undefined, remove: () => undefined }),
      killAll: () => undefined,
    };
    time = { delayedCall: () => ({ remove: () => undefined }) };
    scene = { pause: () => undefined, resume: () => undefined };

    constructor(_key?: string) {}
  }

  return {
    default: {
      Scene,
      Scenes: { Events: { SHUTDOWN: "shutdown" } },
      Math: { Between: (min: number) => min },
      Geom: { Rectangle },
      GameObjects: { Text: TextStub, Container: Stub },
      __texts: texts,
    },
  };
});

import Phaser from "phaser";
import { GameShell } from "../../shell/GameShell";
import { pestaBintangGame } from "./index";
import type { PestaScene } from "./scene";
import type { PestaSession } from "./session";

interface RecordedText {
  value: string;
  style: { fontSize?: string };
}

describe("pesta-bintang scene", () => {
  it("renders order, board and a minigame through the pixel kit without a canvas", () => {
    expect(pestaBintangGame.meta.pixelArt).toBe(true);
    const shell = new GameShell({
      title: pestaBintangGame.meta.name,
      chips: pestaBintangGame.meta.hud?.map((chip) => ({
        key: chip.key,
        label: chip.label,
        value: chip.initial,
      })),
      pad: pestaBintangGame.meta.pad ?? null,
    });
    const game = pestaBintangGame.create({ shell });
    const scene = game.scenes[0] as PestaScene | undefined;
    expect(scene).toBeDefined();
    if (!scene) return;

    scene.create();
    scene.update(0, 16);
    const session = (scene as unknown as { session: PestaSession }).session;
    // All-CPU seats so the match autoplays past the turn-order wait into a
    // board turn and then the first minigame.
    session.toggleHuman(0);
    let sawBoard = false;
    let sawMgPlay = false;
    for (let i = 0; i < 1500 && !sawMgPlay; i += 1) {
      scene.update(0, 250);
      if (session.state.phase === "board") sawBoard = true;
      if (session.state.phase === "mg" && session.state.mg?.phase === "play") sawMgPlay = true;
      if (session.state.phase === "results") break;
    }
    expect(sawBoard).toBe(true);
    expect(sawMgPlay).toBe(true);

    scene.cheatCoins();
    scene.cheatStar();
    scene.update(0, 16);
    scene.requestHint();
    scene.update(0, 16);
    scene.restartLevel();
    scene.update(0, 16);
    scene.setPaused(true);
    scene.setPaused(false);
    scene.update(0, 16);

    const texts = (Phaser as unknown as { __texts: RecordedText[] }).__texts;
    expect(texts.length).toBeGreaterThan(50);
    const allowed = new Set(["12px", "14px", "16px", "24px", "32px", "40px"]);
    const pictographs = /[\u{1F000}-\u{1FAFF}\u2600-\u2BFF\uFE0F]/u;
    for (const text of texts) {
      expect(allowed.has(text.style.fontSize ?? "")).toBe(true);
      expect(text.value).not.toMatch(pictographs);
    }

    game.destroy();
    shell.destroy();
  });
});
