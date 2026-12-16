// @vitest-environment happy-dom
import { describe, expect, it, vi } from "vitest";

// happy-dom has no canvas, so Phaser is replaced by tiny drawing stubs. This
// exercises the scene's create/render/input paths without booting Phaser.
vi.mock("phaser", () => {
  class Stub {
    x = 0;
    y = 0;
    alpha = 1;
    scale = 1;

    setDepth(): this {
      return this;
    }
    setOrigin(): this {
      return this;
    }
    setAlpha(value = 1): this {
      this.alpha = value;
      return this;
    }
    setScale(value = 1): this {
      this.scale = value;
      return this;
    }
    setPosition(x = 0, y = 0): this {
      this.x = x;
      this.y = y;
      return this;
    }
    setText(): this {
      return this;
    }
    setInteractive(): this {
      return this;
    }
    on(): this {
      return this;
    }
    add(): this {
      return this;
    }
    removeAll(): this {
      return this;
    }
    destroy(): void {}
    clear(): void {}
    fillStyle(): this {
      return this;
    }
    lineStyle(): this {
      return this;
    }
    fillRect(): this {
      return this;
    }
    strokeRect(): this {
      return this;
    }
    fillRoundedRect(): this {
      return this;
    }
    strokeRoundedRect(): this {
      return this;
    }
    fillCircle(): this {
      return this;
    }
    strokeCircle(): this {
      return this;
    }
    lineBetween(): this {
      return this;
    }
  }

  class Scene {
    add = {
      graphics: () => new Stub(),
      container: () => new Stub(),
      text: () => new Stub(),
      rectangle: () => new Stub(),
      circle: () => new Stub(),
      tileSprite: () => new Stub(),
      zone: () => new Stub(),
    };
    textures = {
      exists: () => false,
      createCanvas: () => null,
    };
    tweens = { add: () => ({ stop: () => undefined }), killAll: () => undefined };
    scale = { width: 960, height: 640, on: () => undefined, off: () => undefined };
    input = {
      keyboard: { on: () => undefined, removeAllListeners: () => undefined },
      on: () => undefined,
      off: () => undefined,
      mouse: { disableContextMenu: () => undefined },
    };
    cameras = { main: { setBackgroundColor: () => undefined, shake: () => undefined } };
    events = { once: () => undefined };
    scene = { pause: () => undefined, resume: () => undefined };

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
import { swordMasterGame } from "./index";
import type { SwordMasterScene } from "./scene";
import type { SwordSession } from "./session";

describe("sword-master scene", () => {
  it("renders the start, map, combat, reward and dialogs without a canvas", () => {
    expect(swordMasterGame.meta.pixelArt).toBe(true);
    const shell = new GameShell({
      title: swordMasterGame.meta.name,
      chips: swordMasterGame.meta.hud?.map((chip) => ({
        key: chip.key,
        label: chip.label,
        value: chip.initial,
      })),
      pad: swordMasterGame.meta.pad ?? null,
    });
    const game = swordMasterGame.create({ shell });
    const scene = game.scenes[0] as SwordMasterScene | undefined;
    expect(scene).toBeDefined();
    if (!scene) return;

    scene.create();
    expect(shell.root.querySelector('[data-control="play"]')).not.toBeNull();

    // Start a run through the public restart path (new run at level 1).
    game.restart?.();
    scene.update();

    // Pad "play" on the map enters the fight.
    const play = shell.root.querySelector<HTMLButtonElement>('[data-control="play"]');
    play?.dispatchEvent(new Event("pointerdown", { bubbles: true }));
    scene.update();
    const session = (scene as unknown as { session: SwordSession }).session;
    expect(session.run?.screen).toBe("combat");

    // End the turn through the pad, then cheat to the reward screen.
    const end = shell.root.querySelector<HTMLButtonElement>('[data-control="end"]');
    end?.dispatchEvent(new Event("pointerdown", { bubbles: true }));
    scene.update();
    expect(session.run?.combat?.turn).toBe(2);

    scene.applyCheatAction("win");
    expect(session.run?.screen).toBe("reward");
    session.chooseReward(-1);
    expect(session.run?.screen).toBe("map");

    scene.showHint();
    scene.openLevels();
    shell.hideDialog("levels");
    game.help?.();
    shell.hideDialog("help");
    game.cheats?.();
    shell.hideDialog("cheats");
    game.pause?.(true);
    game.pause?.(false);

    scene.restartLevel();
    expect(session.run?.level).toBe(1);
    game.destroy();
    shell.destroy();
  });
});
