// @vitest-environment happy-dom
import { describe, expect, it, vi } from "vitest";

// happy-dom has no canvas, so Phaser is replaced by tiny drawing stubs. This
// exercises the poker scene's create/render/input/session code paths.
const textLog = vi.hoisted(() => [] as string[]);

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
    lineStyle(): this {
      return this;
    }
    lineBetween(): this {
      return this;
    }
  }

  class Container {
    setDepth(): this {
      return this;
    }
    add(): this {
      return this;
    }
    removeAll(): this {
      return this;
    }
  }

  class Text {
    constructor(_x?: number, _y?: number, value?: string) {
      textLog.push(String(value ?? ""));
    }
    setOrigin(): this {
      return this;
    }
    setDepth(): this {
      return this;
    }
    setVisible(): this {
      return this;
    }
    setPosition(): this {
      return this;
    }
    setText(): this {
      return this;
    }
    setAlpha(): this {
      return this;
    }
    setWordWrapWidth(): this {
      return this;
    }
    setAlign(): this {
      return this;
    }
  }

  class Zone {
    setOrigin(): this {
      return this;
    }
    setInteractive(): this {
      return this;
    }
    on(): this {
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
    setSize(): this {
      return this;
    }
  }

  class Scene {
    add = {
      container: () => new Container(),
      graphics: () => new Graphics(),
      text: (...args: unknown[]) => new Text(...(args as [number, number, string])),
      zone: () => new Zone(),
      tileSprite: () => new TileSprite(),
    };
    time = { delayedCall: () => ({ remove: () => undefined }) };
    scale = { width: 900, height: 640, on: () => undefined, off: () => undefined };
    input = {
      on: () => undefined,
      off: () => undefined,
      keyboard: { on: () => undefined, off: () => undefined, removeAllListeners: () => undefined },
    };
    textures = { exists: () => false, createCanvas: () => null };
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
      __texts: textLog,
    },
  };
});

import Phaser from "phaser";
import { GameShell } from "../../shell/GameShell";
import { pokerGame } from "./index";
import type { PokerScene } from "./scene";

describe("poker scene", () => {
  it("creates, renders, toggles cheats and restarts without a canvas", () => {
    const shell = new GameShell({
      title: pokerGame.meta.name,
      chips: pokerGame.meta.hud?.map((chip) => ({
        key: chip.key,
        label: chip.label,
        value: chip.initial,
      })),
      pad: pokerGame.meta.pad ?? null,
    });
    const game = pokerGame.create({ shell });
    const scene = game.scenes[0] as PokerScene | undefined;
    expect(scene).toBeDefined();
    if (!scene) return;

    scene.create();
    scene.update();
    expect(scene.session.state).toBeTruthy();

    scene.togglePeekCheat();
    scene.toggleTimidCheat();
    scene.toggleTurboCheat();
    scene.restartLevel();
    scene.nextLevel();
    scene.setPaused(true);
    scene.setPaused(false);
    scene.update();

    expect(pokerGame.meta.pixelArt).toBe(true);

    game.destroy();
    shell.destroy();
  });

  it("keeps a four-player room seat row and own panel distinct at 360px", () => {
    const shell = new GameShell({
      title: pokerGame.meta.name,
      chips: pokerGame.meta.hud?.map((chip) => ({
        key: chip.key,
        label: chip.label,
        value: chip.initial,
      })),
      pad: pokerGame.meta.pad ?? null,
    });
    const game = pokerGame.create({ shell });
    const scene = game.scenes[0] as PokerScene | undefined;
    expect(scene).toBeDefined();
    if (!scene) return;

    scene.create();
    // The narrow phone viewport is the tightest layout the scene must survive.
    const scale = scene.scale as unknown as { width: number; height: number };
    scale.width = 360;
    scale.height = 416;
    const texts = (Phaser as unknown as { __texts: string[] }).__texts;
    texts.length = 0;

    scene.session.setOnline({
      seat: 2,
      isHost: true,
      code: "ROOM",
      names: ["Ann", "Bob", "Cid", "Dee"],
      send: () => undefined,
      publish: () => undefined,
    });
    scene.session.startOnline();

    const joined = texts.join("\n");
    const exact = (needle: string): number => texts.filter((entry) => entry === needle).length;
    // Seat 2 is the local player: it belongs in the panel, never in the row.
    expect(joined).toContain("Ann");
    expect(joined).toContain("Bob");
    expect(joined).toContain("Dee");
    expect(joined).toMatch(/CID\s+\d+ CHIPS/);
    expect(exact("Ann")).toBe(1);
    expect(exact("Bob")).toBe(1);
    expect(exact("Dee")).toBe(1);
    expect(exact("Cid")).toBe(0);

    game.destroy();
    shell.destroy();
  });
});
