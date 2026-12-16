// @vitest-environment happy-dom
import { beforeEach, describe, expect, it, vi } from "vitest";

// happy-dom has no canvas, so Phaser is replaced by tiny drawing stubs. This
// exercises the scene's layout/render/dialog code paths without a renderer.
vi.mock("phaser", () => {
  class Stub {
    add(): this {
      return this;
    }
    destroy(): this {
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
    getBounds(): { height: number; width: number } {
      return { height: 140, width: 400 };
    }
    lineStyle(): this {
      return this;
    }
    on(): this {
      return this;
    }
    setAlpha(): this {
      return this;
    }
    setDepth(): this {
      return this;
    }
    setInteractive(): this {
      return this;
    }
    setLetterSpacing(): this {
      return this;
    }
    setMaxLines(): this {
      return this;
    }
    setOrigin(): this {
      return this;
    }
    setScale(): this {
      return this;
    }
    setSize(): this {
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
      tileSprite: () => new Stub(),
      zone: () => new Stub(),
    };
    textures = { exists: () => true, createCanvas: () => null };
    scale = { width: 800, height: 600, on: () => undefined, off: () => undefined };
    input = {
      keyboard: { on: () => undefined, off: () => undefined, addCapture: () => undefined },
      mouse: { disableContextMenu: () => undefined },
      on: () => undefined,
      off: () => undefined,
    };
    cameras = { main: { setBackgroundColor: () => undefined } };
    events = { once: () => undefined };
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
import { pemimpinNusantaraGame } from "./index";
import type { PemimpinScene } from "./scene";
import { loadSave, saveSave } from "./session";

interface SceneInternals {
  tab: string;
  sel: number;
  build(): void;
  handleKey(event: KeyboardEvent): void;
  janjiPick: number[];
}

function mount(): { shell: GameShell; scene: PemimpinScene; game: ReturnType<typeof pemimpinNusantaraGame.create> } {
  const shell = new GameShell({
    title: pemimpinNusantaraGame.meta.name,
    chips: pemimpinNusantaraGame.meta.hud?.map((chip) => ({
      key: chip.key,
      label: chip.label,
      value: chip.initial,
    })),
    pad: pemimpinNusantaraGame.meta.pad ?? null,
  });
  const game = pemimpinNusantaraGame.create({ shell });
  const scene = game.scenes[0] as PemimpinScene;
  scene.create();
  return { shell, scene, game };
}

function key(k: string, code = ""): KeyboardEvent {
  return {
    key: k,
    code,
    ctrlKey: false,
    metaKey: false,
    altKey: false,
    target: null,
    preventDefault: () => undefined,
  } as unknown as KeyboardEvent;
}

describe("pemimpin-nusantara scene", () => {
  beforeEach(() => localStorage.clear());

  function seedResumeSave(level: number): void {
    const save = loadSave(localStorage);
    save.progress.unlockedLevel = level;
    save.progress.currentLevel = level;
    saveSave(localStorage, save);
  }

  it.each([100, 101])("shows resumed level %i in the HUD level chip", (level) => {
    seedResumeSave(level);
    const { shell, scene } = mount();
    expect(scene.session.levelNum).toBe(level);
    const chip = [...shell.root.querySelectorAll(".shell-chip")].find(
      (node) => node.querySelector(".shell-chip-label")?.textContent?.trim() === "LEVEL",
    );
    expect(chip?.querySelector("b")?.textContent).toBe(`L${level}`);
    shell.destroy();
  });

  it("mounts, renders and wires the shell dialogs", () => {
    const { shell, scene, game } = mount();
    expect(scene.session.state.phase).toBe("janji");
    const chips = shell.root.querySelectorAll(".shell-chip b");
    expect(chips.length).toBe(7);
    game.help?.();
    expect(shell.isDialogOpen("help")).toBe(true);
    game.cheats?.();
    expect(shell.isDialogOpen("cheats")).toBe(true);
    game.pause?.(true);
    expect(scene.session.paused).toBe(true);
    game.pause?.(false);
    expect(scene.session.paused).toBe(false);
    game.restart?.();
    expect(scene.session.state.phase).toBe("janji");
    shell.destroy();
  });

  it("renders staff, promises, budget, desk, reports and team views", () => {
    const { shell, scene } = mount();
    const view = scene as unknown as SceneInternals;
    scene.jumpToLevel(29); // tier 2 has a cabinet -> staff phase
    expect(scene.session.state.phase).toBe("staff");
    view.build();
    scene.session.appointStaff(0);
    view.build();
    scene.session.announcePromises([0, 1, 2]);
    view.build();
    expect(scene.session.state.phase).toBe("budget");
    scene.session.setBudget([25, 25, 25, 25]);
    view.build();
    expect(scene.session.state.phase).toBe("play");

    for (const tab of ["desk", "aspirasi", "tim"]) {
      view.tab = tab;
      view.build();
    }
    // Exercise the instruction sub-phase by moving to the first instruction turn.
    const state = scene.session.state;
    while (state.round % Math.max(4, state.lv.instrEvery) !== Math.max(4, state.lv.instrEvery) - 1 && state.round < state.lv.gov - 1) {
      scene.session.chooseOption(0);
      if (scene.session.over) break;
    }
    view.tab = "desk";
    view.build();
    shell.destroy();
  });

  it("renders the compact layout on short canvases", () => {
    const { shell, scene } = mount();
    const view = scene as unknown as SceneInternals;
    const scale = (scene as unknown as { scale: { width: number; height: number } }).scale;
    scale.width = 360;
    scale.height = 360;
    view.build();
    expect(scene.session.state.phase).toBe("janji");
    shell.destroy();
  });

  it("handles keyboard and cheat toggles", () => {
    const { shell, scene } = mount();
    const view = scene as unknown as SceneInternals;
    view.handleKey(key("1"));
    view.handleKey(key("2"));
    view.handleKey(key("3"));
    expect(view.janjiPick).toEqual([0, 1, 2]);
    view.handleKey(key("Enter", "Enter"));
    expect(scene.session.state.phase).toBe("budget");
    view.handleKey(key("ArrowRight", "ArrowRight"));
    view.handleKey(key("+"));
    view.handleKey(key("Enter", "Enter"));
    expect(scene.session.state.phase).toBe("play");
    view.handleKey(key("s"));
    view.handleKey(key("Tab", "Tab"));
    view.handleKey(key("Tab", "Tab"));
    view.handleKey(key("a"));
    view.handleKey(key("t"));
    view.handleKey(key("ArrowLeft", "ArrowLeft"));
    view.handleKey(key("Enter", "Enter"));
    expect(scene.toggleHintCheat()).toBe(true);
    expect(scene.hinting).toBe(true);
    expect(scene.toggleNumbersCheat()).toBe(true);
    expect(scene.numbersOn).toBe(true);
    scene.boostCheat();
    scene.moneyCheat();
    scene.shieldCheat();
    view.handleKey(key("r"));
    shell.destroy();
  });
});
