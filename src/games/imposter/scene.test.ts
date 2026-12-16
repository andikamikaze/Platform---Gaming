// @vitest-environment happy-dom
import { describe, expect, it, vi } from "vitest";

// happy-dom has no canvas, so Phaser is replaced by tiny drawing stubs. This
// exercises the imposter scene's create/layout/render/input/phase code paths.
vi.mock("phaser", () => {
  class Stub {
    input: { hitArea: unknown } | null = null;
    children: Stub[] = [];
    height = 14;
    setDepth(): this {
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
    setDisplaySize(): this {
      return this;
    }
    setAlpha(): this {
      return this;
    }
    setVisible(): this {
      return this;
    }
    setColor(): this {
      return this;
    }
    setText(): this {
      return this;
    }
    setWordWrapWidth(): this {
      return this;
    }
    setInteractive(): this {
      return this;
    }
    on(): this {
      return this;
    }
    add(child: Stub): this {
      this.children.push(child);
      return this;
    }
    removeAll(): this {
      this.children = [];
      return this;
    }
    clear(): void {}
    fillStyle(): this {
      return this;
    }
    fillRect(): this {
      return this;
    }
  }

  class Scene {
    add = {
      graphics: () => new Stub(),
      text: () => new Stub(),
      zone: () => new Stub(),
      container: () => new Stub(),
      tileSprite: () => new Stub(),
    };
    textures = {
      exists: () => false,
      createCanvas: () => ({
        context: { fillStyle: "", fillRect: () => undefined },
        refresh: () => undefined,
      }),
    };
    scale = { width: 900, height: 640, on: () => undefined, off: () => undefined };
    keyHandlers: Array<{ handler: (event: unknown) => void; context: unknown }> = [];
    input = {
      keyboard: {
        on: (_event: string, handler: (event: unknown) => void, context?: unknown) => {
          this.keyHandlers.push({ handler, context });
        },
        off: () => {
          this.keyHandlers = [];
        },
        removeAllListeners: () => {
          this.keyHandlers = [];
        },
      },
    };
    cameras = { main: { setBackgroundColor: () => undefined } };
    events = { once: () => undefined };
    tweens = {
      add: () => ({ stop: () => undefined }),
      killAll: () => undefined,
    };
    scene = { pause: () => undefined, resume: () => undefined };

    constructor(_key?: string) {}

    fireKey(code: string): void {
      const event = {
        code,
        key: "",
        target: null,
        ctrlKey: false,
        metaKey: false,
        altKey: false,
        preventDefault: () => undefined,
      };
      for (const { handler, context } of this.keyHandlers) handler.call(context, event);
    }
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
import { imposterGame } from "./index";
import type { ImposterScene } from "./scene";

describe("imposter scene", () => {
  it("draws every phase and restarts without a canvas", () => {
    expect(imposterGame.meta.pixelArt).toBe(true);
    const shell = new GameShell({
      title: imposterGame.meta.name,
      chips: imposterGame.meta.hud?.map((chip) => ({
        key: chip.key,
        label: chip.label,
        value: chip.initial,
      })),
      pad: imposterGame.meta.pad ?? null,
    });
    const game = imposterGame.create({ shell });
    const scene = game.scenes[0] as ImposterScene | undefined;
    expect(scene).toBeDefined();
    if (!scene) return;

    scene.create();
    scene.update(0, 16);

    const keyboard = scene as unknown as { fireKey: (code: string) => void };
    keyboard.fireKey("ArrowDown");
    keyboard.fireKey("ArrowUp");
    keyboard.fireKey("KeyH");
    keyboard.fireKey("KeyH");
    keyboard.fireKey("KeyC");
    keyboard.fireKey("KeyC");

    // Walk clue -> discussion -> vote through the session's public steps.
    scene.session.startClues();
    for (let guard = 0; guard < 6 && scene.session.phase === "clue"; guard += 1) {
      scene.session.advanceClueRound();
    }
    expect(scene.session.phase).toBe("discussion");
    scene.update(0, 16);
    scene.session.openVote();
    const votable = scene.session.votablePlayers();
    if (votable[0]) scene.session.selectVote(votable[0].id);
    scene.session.confirmVote();

    if (scene.session.phase === "runoff") {
      const candidate = (scene.session.runoffCandidates ?? []).find((id) => id !== 0);
      if (candidate !== undefined) scene.session.selectVote(candidate);
      scene.session.confirmRunoff();
    }
    if (scene.session.phase === "guess") {
      scene.session.submitGuess("definitely not the word");
    }

    scene.applyCheat("word");
    expect(scene.revealWordEnabled).toBe(true);
    scene.applyCheat("imposters");
    expect(scene.revealImpostersEnabled).toBe(true);
    scene.applyCheat("crew");

    scene.restartLevel();
    scene.setPaused(true);
    scene.setPaused(false);
    scene.update(0, 16);

    game.destroy();
    shell.destroy();
  });
});
