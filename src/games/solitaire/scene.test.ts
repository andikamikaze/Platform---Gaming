// @vitest-environment happy-dom
import { describe, expect, it, vi } from "vitest";

// happy-dom has no canvas, so Phaser is replaced by tiny drawing stubs. This
// exercises the scene's create/render/input/dialog code paths without a GPU.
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
    setInteractive(): this {
      return this;
    }
    on(): this {
      return this;
    }
  }

  class Container {
    add(): this {
      return this;
    }
    removeAll(): this {
      return this;
    }
    setPosition(): this {
      return this;
    }
    setScale(): this {
      return this;
    }
    setVisible(): this {
      return this;
    }
    setDepth(): this {
      return this;
    }
  }

  class Text {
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
    setAlpha(): this {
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
    setPosition(): this {
      return this;
    }
    setVisible(): this {
      return this;
    }
  }

  class Scene {
    add = {
      graphics: () => new Graphics(),
      container: () => new Container(),
      text: () => new Text(),
      tileSprite: () => new TileSprite(),
    };
    // Pattern textures short-circuit to their key when the texture exists.
    textures = { exists: () => true };
    time = { delayedCall: () => ({ remove: () => undefined }), now: 0 };
    scale = { width: 900, height: 640, on: () => undefined, off: () => undefined };
    input = {
      mouse: { disableContextMenu: () => undefined },
      keyboard: { on: () => undefined, removeAllListeners: () => undefined },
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
import { solitaireGame } from "./index";
import type { SolitaireScene } from "./scene";
import type { SolitaireSession } from "./session";

describe("solitaire scene", () => {
  it("creates, renders, peeks at the bot board and restarts without a canvas", () => {
    const shell = new GameShell({
      title: solitaireGame.meta.name,
      chips: solitaireGame.meta.hud?.map((chip) => ({
        key: chip.key,
        label: chip.label,
        value: chip.initial,
      })),
      pad: solitaireGame.meta.pad ?? null,
    });
    const game = solitaireGame.create({ shell });
    const scene = game.scenes[0] as SolitaireScene | undefined;
    expect(scene).toBeDefined();
    expect(solitaireGame.meta.pixelArt).toBe(true);
    if (!scene) return;

    scene.create();
    scene.update(1000);

    // Opponent peek and keyboard cursor exercise the extra draw paths.
    const session = (scene as unknown as { session: SolitaireSession }).session;
    session.toggleOpponent();
    session.moveCursor(1);
    scene.update(2000);
    session.toggleOpponent();

    scene.hint();
    scene.restartLevel();
    scene.nextLevel();
    scene.setPaused(true);
    scene.setPaused(false);
    scene.update(3000);

    game.destroy();
    shell.destroy();
  });

  it("re-lays out a narrow 360x640 stage through the two-row status bar", () => {
    const shell = new GameShell({
      title: solitaireGame.meta.name,
      chips: solitaireGame.meta.hud?.map((chip) => ({
        key: chip.key,
        label: chip.label,
        value: chip.initial,
      })),
      pad: solitaireGame.meta.pad ?? null,
    });
    const game = solitaireGame.create({ shell });
    const scene = game.scenes[0] as SolitaireScene | undefined;
    expect(scene).toBeDefined();
    if (!scene) return;

    scene.create();
    // The stub scene keeps its scale object mutable, so the narrow branch of
    // layout() (stacked status bar) runs on the next full render.
    const scale = (scene as unknown as { scale: { width: number; height: number } }).scale;
    scale.width = 360;
    scale.height = 640;
    scene.restartLevel();
    scene.update(500);

    game.destroy();
    shell.destroy();
  });
});
