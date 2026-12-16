// @vitest-environment happy-dom
import { describe, expect, it, vi } from "vitest";

// happy-dom has no canvas, so Phaser is replaced by tiny drawing stubs. This
// exercises the scene's create/layout/render/season/tool/restart code paths.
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
    setScrollFactor(): this {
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
    setTexture(): this {
      return this;
    }
  }

  class Text {
    text = "";
    width = 0;
    height = 14;
    setText(value: string): this {
      this.text = value;
      this.width = value.length * 7;
      return this;
    }
    setOrigin(): this {
      return this;
    }
    setPosition(): this {
      return this;
    }
    setDepth(): this {
      return this;
    }
    setScrollFactor(): this {
      return this;
    }
    setVisible(): this {
      return this;
    }
    setWordWrapWidth(): this {
      return this;
    }
  }

  class Scene {
    private readonly made = new Set<string>();
    add = {
      graphics: () => new Graphics(),
      tileSprite: () => new TileSprite(),
      text: () => new Text(),
    };
    textures = {
      exists: (key: string) => this.made.has(key),
      createCanvas: (key: string) => {
        this.made.add(key);
        return {
          context: { fillStyle: "", fillRect: () => undefined },
          refresh: () => undefined,
        };
      },
    };
    scale = { width: 900, height: 640, on: () => undefined, off: () => undefined };
    input = {
      on: () => undefined,
      off: () => undefined,
      keyboard: {
        on: () => undefined,
        off: () => undefined,
        removeAllListeners: () => undefined,
        addCapture: () => undefined,
        createCursorKeys: () => null,
        addKeys: () => ({}),
      },
    };
    cameras = {
      main: {
        setBackgroundColor: () => undefined,
        getWorldPoint: (x: number, y: number) => ({ x, y }),
        scrollX: 0,
        scrollY: 0,
        width: 900,
        height: 640,
      },
    };
    events = { once: () => undefined };
    scene = { pause: () => undefined, resume: () => undefined };
    time = { delayedCall: () => ({ remove: () => undefined }) };
    tweens = { add: () => ({ remove: () => undefined }) };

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
import { WORLD_W, type FarmPlot } from "./logic";
import { farmingMiniGame } from "./index";
import type { FarmScene } from "./scene";
import type { FarmSession } from "./session";

function makeShell(): GameShell {
  return new GameShell({
    title: farmingMiniGame.meta.name,
    chips: farmingMiniGame.meta.hud?.map((chip) => ({
      key: chip.key,
      label: chip.label,
      value: chip.initial,
    })),
    pad: farmingMiniGame.meta.pad ?? null,
  });
}

describe("farming scene", () => {
  it("declares pixel art and renders the farm, seasons, tools and dialogs without a canvas", () => {
    expect(farmingMiniGame.meta.pixelArt).toBe(true);
    const shell = makeShell();
    const game = farmingMiniGame.create({ shell });
    const scene = game.scenes[0] as FarmScene | undefined;
    expect(scene).toBeDefined();
    if (!scene) return;

    scene.create();
    scene.update(0, 16);

    // Paint one plot of every crop stage inside the camera view, then walk the
    // season across two palette steps.
    const session = (scene as unknown as { session: FarmSession }).session;
    const state = session.state;
    const index = Math.floor(state.player.y) * WORLD_W + Math.floor(state.player.x);
    const put = (offset: number, plot: FarmPlot): void => {
      const i = index + offset;
      state.tiles = state.tiles.slice(0, i) + "S" + state.tiles.slice(i + 1);
      state.plots[i] = plot;
    };
    put(0, { crop: "tomato", st: "ripe", water: 4000, growth: 20000, dry: 0 });
    put(1, { crop: "carrot", st: "planted", water: 0, growth: 5000, dry: 120 });
    put(2, { crop: "pumpkin", st: "withered", water: 0, growth: 9000, dry: 0 });
    state.remain = Math.floor(state.seasonMs * 0.4);
    scene.update(0, 16);
    state.remain = Math.floor(state.seasonMs * 0.1);
    scene.update(0, 16);

    session.nextTool();
    session.cycleSeed();
    scene.update(0, 16);

    scene.showHint();
    scene.runCheat("water");
    expect(scene.cheatFlags().water).toBe(true);
    scene.runCheat("speed");
    scene.runCheat("freeze");
    expect(scene.cheatFlags()).toEqual({ water: true, speed: true, freeze: true });

    scene.changeLevel(1);
    scene.changeLevel(-1);
    scene.nextLevel();
    scene.restartLevel();
    scene.setPaused(true);
    scene.setPaused(false);
    scene.update(0, 16);

    scene.openHelp();
    expect(shell.isDialogOpen("help")).toBe(true);
    shell.hideDialog("help");
    scene.openCheats();
    expect(shell.isDialogOpen("cheats")).toBe(true);
    shell.hideDialog("cheats");

    game.destroy();
    shell.destroy();
  });
});
