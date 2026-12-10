// @vitest-environment happy-dom
import { describe, expect, it, vi } from "vitest";

// happy-dom has no canvas, so Phaser is replaced by tiny drawing stubs. This
// exercises the scene's layout/render/dialog code paths without a renderer.
vi.mock("phaser", () => {
  class Stub {
    add(): this {
      return this;
    }
    arc(): this {
      return this;
    }
    beginPath(): this {
      return this;
    }
    clear(): this {
      return this;
    }
    closePath(): this {
      return this;
    }
    destroy(): void {}
    fillCircle(): this {
      return this;
    }
    fillEllipse(): this {
      return this;
    }
    fillGradientStyle(): this {
      return this;
    }
    fillPath(): this {
      return this;
    }
    fillRect(): this {
      return this;
    }
    fillRoundedRect(): this {
      return this;
    }
    fillStyle(): this {
      return this;
    }
    fillTriangle(): this {
      return this;
    }
    lineBetween(): this {
      return this;
    }
    lineStyle(): this {
      return this;
    }
    lineTo(): this {
      return this;
    }
    moveTo(): this {
      return this;
    }
    on(): this {
      return this;
    }
    setInteractive(): this {
      return this;
    }
    setLetterSpacing(): this {
      return this;
    }
    setOrigin(): this {
      return this;
    }
    setScale(): this {
      return this;
    }
    setText(): this {
      return this;
    }
    strokeCircle(): this {
      return this;
    }
    strokeEllipse(): this {
      return this;
    }
    strokePath(): this {
      return this;
    }
    strokeRect(): this {
      return this;
    }
    strokeRoundedRect(): this {
      return this;
    }
  }

  class Scene {
    add = {
      container: () => new Stub(),
      graphics: () => new Stub(),
      rectangle: () => new Stub(),
      text: () => new Stub(),
    };
    scale = { width: 800, height: 600, on: () => undefined, off: () => undefined };
    input = {
      keyboard: { on: () => undefined, off: () => undefined },
      mouse: { disableContextMenu: () => undefined },
      on: () => undefined,
      off: () => undefined,
    };
    cameras = { main: { setBackgroundColor: () => undefined } };
    events = { once: () => undefined };
    time = { delayedCall: () => ({ remove: () => undefined }) };
    sys = { isActive: () => true };
  }

  return {
    default: {
      Scene,
      Scenes: { Events: { SHUTDOWN: "shutdown" } },
    },
  };
});

import { GameShell } from "../../shell/GameShell";
import { escapeRoomGame } from "./index";
import type { EscapeRoomScene } from "./scene";

function mount(): { shell: GameShell; scene: EscapeRoomScene } {
  const shell = new GameShell({
    title: escapeRoomGame.meta.name,
    chips: escapeRoomGame.meta.hud?.map((chip) => ({ key: chip.key, label: chip.label, value: chip.initial })),
    pad: escapeRoomGame.meta.pad ?? null,
  });
  const game = escapeRoomGame.create({ shell });
  const scene = game.scenes[0] as EscapeRoomScene;
  scene.create();
  return { shell, scene };
}

describe("escape-room scene rendering", () => {
  it("mounts the ready screen and starts a room", () => {
    const { shell, scene } = mount();
    scene.update();
    expect(scene.session.phase).toBe("ready");
    scene.startLevel();
    scene.update();
    expect(scene.session.phase).toBe("play");
    shell.destroy();
  });

  it("renders actions, dialogs, cheats and the result without a canvas", () => {
    const { shell, scene } = mount();
    scene.startLevel();

    scene.session.inspect("rug");
    scene.openKeypad();
    scene.openNotes();
    scene.hint();
    scene.cheat("clues");
    scene.cheat("order");
    scene.cheat("items");
    scene.cheat("unlock");
    scene.cheat("code");
    scene.cheat("autofill");
    scene.cheat("ap");
    scene.cheat("win");
    expect(scene.session.phase).toBe("over");
    expect(scene.session.isWin).toBe(true);

    scene.restartLevel();
    expect(scene.session.phase).toBe("play");
    scene.cheat("clues");
    scene.cheat("order");
    scene.session.enterCode(scene.session.code);
    expect(scene.session.progressData.unlocked).toBe(2);
    scene.nextLevel();
    expect(scene.session.levelIndex).toBe(2);

    scene.setPaused(true);
    scene.setPaused(false);
    shell.destroy();
  });

  it("wires the GameInstance lifecycle and help/cheats dialogs", () => {
    const shell = new GameShell({ title: escapeRoomGame.meta.name });
    const game = escapeRoomGame.create({ shell });
    game.help?.();
    game.cheats?.();
    game.pause?.(true);
    game.pause?.(false);
    game.restart?.();
    game.destroy();
    shell.destroy();
  });
});
