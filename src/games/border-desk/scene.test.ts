// @vitest-environment happy-dom
import { describe, expect, it, vi } from "vitest";

// happy-dom has no canvas, so Phaser is replaced by tiny drawing stubs. This
// exercises the scene's create/render/input/dialog code paths.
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

  class Rectangle {
    input = null;
    setDepth(): this {
      return this;
    }
    setInteractive(): this {
      return this;
    }
    on(): this {
      return this;
    }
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
    height = 16;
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
    setColor(): this {
      return this;
    }
    setLetterSpacing(): this {
      return this;
    }
    setAlpha(): this {
      return this;
    }
    setScale(): this {
      return this;
    }
    destroy(): void {
      return undefined;
    }
  }

  class Container {
    add(): this {
      return this;
    }
    setDepth(): this {
      return this;
    }
    setPosition(): this {
      return this;
    }
    setScale(): this {
      return this;
    }
    bringToTop(): this {
      return this;
    }
    destroy(): void {
      return undefined;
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

  class Scene {
    add = {
      graphics: () => new Graphics(),
      rectangle: () => new Rectangle(),
      text: () => new Text(),
      container: () => new Container(),
      tileSprite: () => new TileSprite(),
    };
    textures = {
      exists: () => false,
      createCanvas: () => ({ context: { fillStyle: "", fillRect: () => undefined }, refresh: () => undefined }),
    };
    tweens = { add: () => ({ stop: () => undefined }), killAll: () => undefined };
    time = { delayedCall: () => ({ remove: () => undefined }) };
    scale = { width: 900, height: 640, on: () => undefined, off: () => undefined };
    input = {
      on: () => undefined,
      off: () => undefined,
      activePointer: { x: 0, y: 0 },
      mouse: { disableContextMenu: () => undefined },
      keyboard: { on: () => undefined, off: () => undefined, addCapture: () => undefined, removeAllListeners: () => undefined },
    };
    cameras = { main: { setBackgroundColor: () => undefined } };
    events = { once: () => undefined };
    sys = { isActive: () => true };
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
import { borderDeskGame } from "./index";
import type { BorderDeskScene } from "./scene";

interface SceneInternals {
  build(): void;
  toggleDoc(kind: string): void;
  toggleMark(key: string): void;
  decide(kind: "approve" | "deny"): void;
}

describe("border-desk scene", () => {
  it("creates the desk, works a day and restarts without a canvas", () => {
    expect(borderDeskGame.meta.pixelArt).toBe(true);

    const shell = new GameShell({
      title: borderDeskGame.meta.name,
      chips: borderDeskGame.meta.hud?.map((chip) => ({
        key: chip.key,
        label: chip.label,
        value: chip.initial,
      })),
      pad: borderDeskGame.meta.pad ?? null,
    });
    const game = borderDeskGame.create({ shell });
    const scene = game.scenes[0] as BorderDeskScene | undefined;
    expect(scene).toBeDefined();
    if (!scene) return;
    const internals = scene as unknown as SceneInternals;

    scene.create();
    scene.update(0, 16);

    // Work screen: open a document, flag a field and decide.
    scene.session.beginDay();
    internals.build();
    internals.toggleDoc("passport");
    internals.toggleMark("passport:name");
    internals.decide("approve");

    scene.addTimeCheat();
    scene.toggleHintCheat();
    scene.toggleAdviceCheat();
    scene.toggleFreezeCheat();
    scene.toggleNoPenaltyCheat();
    scene.addMoneyCheat();
    scene.setPaused(true);
    scene.setPaused(false);
    scene.update(0, 16);

    // Finish the shift so the summary window renders too.
    scene.session.beginDay();
    internals.build();
    scene.skipDayCheat();
    scene.restartLevel();

    game.destroy();
    shell.destroy();
  });
});
