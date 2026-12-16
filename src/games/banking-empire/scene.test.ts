// @vitest-environment happy-dom
import { beforeEach, describe, expect, it, vi } from "vitest";

// happy-dom has no canvas, so Phaser is replaced by minimal drawing stubs.
// This exercises the banking scene's pixel-kit render paths: desktop wallpaper,
// teller floor, ledger, vault, campaign meters, branch booths, buttons,
// restart/next/pause and the result dialog.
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
    setDepth(): this {
      return this;
    }
    setVisible(): this {
      return this;
    }
    setText(): this {
      return this;
    }
    setPosition(): this {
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

  class Zone {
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
    setScale(): this {
      return this;
    }
    setPosition(): this {
      return this;
    }
  }

  class Scene {
    add = {
      graphics: () => new Graphics(),
      text: () => new Text(),
      tileSprite: () => new TileSprite(),
      zone: () => new Zone(),
      container: () => new Container(),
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
      keyboard: {
        on: () => undefined,
        addCapture: () => undefined,
        removeAllListeners: () => undefined,
      },
    };
    cameras = { main: { setBackgroundColor: () => undefined } };
    events = { once: () => undefined };
    time = {
      delayedCall: (_delay: number, callback: () => void) => {
        callback();
        return { remove: () => undefined };
      },
    };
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
import { bankingEmpireGame } from "./index";
import type { BankingEmpireScene } from "./scene";
import type { BankingEmpireSession } from "./session";

interface SceneInternals {
  session: BankingEmpireSession;
  toast: (message: string) => void;
}

function mount(): { shell: GameShell; scene: BankingEmpireScene; session: BankingEmpireSession } {
  const shell = new GameShell({
    title: bankingEmpireGame.meta.name,
    chips: bankingEmpireGame.meta.hud?.map((chip) => ({
      key: chip.key,
      label: chip.label,
      value: chip.initial,
    })),
    pad: bankingEmpireGame.meta.pad ?? null,
  });
  const game = bankingEmpireGame.create({ shell });
  const scene = game.scenes[0] as BankingEmpireScene;
  scene.create();
  const internals = scene as unknown as SceneInternals;
  return { shell, scene, session: internals.session };
}

function chipValue(shell: GameShell, label: string): string | undefined {
  for (const node of shell.root.querySelectorAll(".shell-chip")) {
    if (node.querySelector(".shell-chip-label")?.textContent === label) {
      return node.querySelector("b")?.textContent ?? undefined;
    }
  }
  return undefined;
}

describe("banking-empire scene", () => {
  beforeEach(() => localStorage.clear());

  it("declares pixel art and wires HUD chips and pad to the real bindings", () => {
    expect(bankingEmpireGame.meta.pixelArt).toBe(true);
    expect(bankingEmpireGame.meta.hud?.map((chip) => chip.key)).toEqual([
      "level",
      "day",
      "money",
      "target",
      "branches",
      "customers",
      "rep",
      "interest",
    ]);
    expect(bankingEmpireGame.meta.pad?.actions?.map((action) => action.id)).toEqual([
      "branch",
      "rate-down",
      "rate-up",
      "marketing",
      "next",
    ]);
    expect(bankingEmpireGame.meta.pad?.dpad).toBe(false);
  });

  it("renders the office, keeps the HUD cadence and restarts, advances and pauses", () => {
    const { shell, scene, session } = mount();
    expect(chipValue(shell, "LEVEL")).toBe("1/100");
    expect(chipValue(shell, "DAY")).toBe("1/30");
    expect(chipValue(shell, "MONEY")).toBe("Rp 1.000.000");
    expect(chipValue(shell, "TARGET")).toBe("Rp 70.040.000");
    expect(chipValue(shell, "BRANCHES")).toBe("1");
    expect(chipValue(shell, "CUSTOMERS")).toBe("100");
    expect(chipValue(shell, "REP")).toBe("50%");
    expect(chipValue(shell, "RATE")).toBe("5%");

    session.nextDay();
    expect(chipValue(shell, "DAY")).toBe("2/30");

    scene.restartLevel();
    expect(chipValue(shell, "DAY")).toBe("1/30");
    scene.nextLevel();
    expect(session.levelIndex).toBe(2);
    scene.setPaused(true);
    scene.setPaused(false);
    scene.update();
    shell.destroy();
  });

  it("renders endless levels with the endless HUD label", () => {
    const { shell, scene, session } = mount();
    session.start(101);
    expect(session.endless).toBe(true);
    expect(chipValue(shell, "LEVEL")).toBe("E1");
    scene.update();
    shell.destroy();
  });

  it("opens the result dialog when the target is reached or a cheat wins", () => {
    const { shell, scene, session } = mount();
    session.state.money = session.level.targetMoney * 2;
    session.nextDay();
    expect(shell.isDialogOpen("result")).toBe(true);
    scene.restartLevel();
    session.cheat("win");
    expect(shell.isDialogOpen("result")).toBe(true);
    shell.destroy();
  });

  it("shows a toast for a rejected action", () => {
    const { shell, scene } = mount();
    expect(() => (scene as unknown as SceneInternals).toast("Not enough funds.")).not.toThrow();
    shell.destroy();
  });
});
