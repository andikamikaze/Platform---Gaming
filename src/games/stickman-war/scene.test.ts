// @vitest-environment happy-dom
import { beforeEach, describe, expect, it, vi } from "vitest";

// happy-dom has no canvas, so Phaser is replaced by minimal drawing stubs.
// This exercises the stickman-war pixel-kit render paths: sky, hills, ground
// tile, gates, keeps, squads, effects, minimap, banner and the result flow.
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

  class Text {
    setOrigin(): this {
      return this;
    }
    setVisible(): this {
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
    setScale(): this {
      return this;
    }
    setPosition(): this {
      return this;
    }
    setWordWrapWidth(): this {
      return this;
    }
  }

  class TileSprite {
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

  class Scene {
    add = {
      graphics: () => new Graphics(),
      text: () => new Text(),
      tileSprite: () => new TileSprite(),
    };
    textures = {
      exists: () => false,
      createCanvas: () => ({
        context: { fillStyle: "", fillRect: () => undefined },
        refresh: () => undefined,
      }),
    };
    scale = { width: 960, height: 540, on: () => undefined, off: () => undefined };
    input = {
      on: () => undefined,
      off: () => undefined,
      keyboard: { on: () => undefined, off: () => undefined },
    };
    cameras = { main: { setBackgroundColor: () => undefined } };
    events = { once: () => undefined };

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
import { stickmanWarGame } from "./index";
import type { StickmanWarScene } from "./scene";
import type { StickmanSession } from "./session";

function mount(): { shell: GameShell; scene: StickmanWarScene; session: StickmanSession } {
  const shell = new GameShell({
    title: stickmanWarGame.meta.name,
    chips: stickmanWarGame.meta.hud?.map((chip) => ({
      key: chip.key,
      label: chip.label,
      value: chip.initial,
    })),
    pad: stickmanWarGame.meta.pad ?? null,
  });
  const game = stickmanWarGame.create({ shell });
  const scene = game.scenes[0] as StickmanWarScene;
  scene.create();
  return { shell, scene, session: scene.session };
}

function chipValue(shell: GameShell, label: string): string | undefined {
  for (const node of shell.root.querySelectorAll(".shell-chip")) {
    if (node.querySelector(".shell-chip-label")?.textContent === label) {
      return node.querySelector("b")?.textContent ?? undefined;
    }
  }
  return undefined;
}

describe("stickman-war scene", () => {
  beforeEach(() => localStorage.clear());

  it("declares pixel art and wires HUD chips and pad to the real bindings", () => {
    expect(stickmanWarGame.meta.pixelArt).toBe(true);
    expect(stickmanWarGame.meta.hud?.map((chip) => chip.key)).toEqual([
      "level",
      "gold",
      "base",
      "enemy",
      "army",
      "first",
      "best",
      "status",
    ]);
    expect(stickmanWarGame.meta.pad?.dpad).toBe(true);
    expect(stickmanWarGame.meta.pad?.actions?.map((action) => action.id)).toEqual([
      "sword",
      "archer",
      "shield",
      "medic",
      "speed",
      "hint",
    ]);
    expect(stickmanWarGame.meta.modes).toEqual(["soloBot", "room"]);
  });

  it("renders the arena and keeps the HUD cadence", () => {
    const { shell, scene } = mount();
    expect(chipValue(shell, "LEVEL")).toBe("1/100");
    expect(chipValue(shell, "MARKAS")).toBe("300");
    expect(chipValue(shell, "PASUKAN")).toBe("0/14");
    expect(chipValue(shell, "STATUS")).toBe("Siap");

    scene.update(0, 16);
    scene.toggleSpeed();
    scene.toggleHint();
    scene.toggleFollow();
    scene.update(0, 16);
    expect(chipValue(shell, "PASUKAN")).toBe("0/14");
    shell.destroy();
  });

  it("opens the result dialog when the enemy base falls and restarts", () => {
    const { shell, scene } = mount();
    scene.applyCheat("nuke");
    scene.update(0, 16);
    expect(shell.isDialogOpen("result")).toBe(true);
    scene.restartLevel();
    expect(shell.isDialogOpen("result")).toBe(false);
    expect(chipValue(shell, "LEVEL")).toBe("1/100");
    shell.destroy();
  });

  it("navigates levels and pauses without touching the session flow", () => {
    const { shell, scene, session } = mount();
    scene.setPaused(true);
    scene.setPaused(false);
    scene.nextLevel();
    expect(session.levelIndex).toBe(2);
    scene.previousLevel();
    expect(session.levelIndex).toBe(1);
    scene.loadLevel(3);
    expect(session.levelIndex).toBe(3);
    scene.update(0, 16);
    shell.destroy();
  });
});
