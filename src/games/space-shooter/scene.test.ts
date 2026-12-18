// @vitest-environment happy-dom
import { beforeEach, describe, expect, it, vi } from "vitest";

// happy-dom has no canvas, so Phaser is replaced by tiny drawing stubs. This
// exercises the scene's mount, layout, render and dialog code paths without a
// renderer, covering the #/play/space-shooter wiring.
vi.mock("phaser", () => {
  class Stub {
    clear(): this { return this; }
    fillGradientStyle(): this { return this; }
    fillStyle(): this { return this; }
    fillRect(): this { return this; }
    fillCircle(): this { return this; }
    fillRoundedRect(): this { return this; }
    strokeRect(): this { return this; }
    strokeCircle(): this { return this; }
    lineStyle(): this { return this; }
    lineBetween(): this { return this; }
    beginPath(): this { return this; }
    moveTo(): this { return this; }
    lineTo(): this { return this; }
    closePath(): this { return this; }
    fillPath(): this { return this; }
    strokePath(): this { return this; }
    setOrigin(): this { return this; }
    setAlpha(): this { return this; }
    setText(): this { return this; }
    setFontSize(): this { return this; }
    setPosition(): this { return this; }
    setVisible(): this { return this; }
  }

  class Scene {
    add = { graphics: () => new Stub(), text: () => new Stub() };
    scale = { width: 800, height: 600, on: () => undefined, off: () => undefined };
    input = {
      keyboard: { on: () => undefined, off: () => undefined },
      on: () => undefined,
      off: () => undefined,
    };
    cameras = { main: { setBackgroundColor: () => undefined } };
    events = { once: () => undefined };
    scene = { pause: () => undefined, resume: () => undefined };
  }

  return {
    default: {
      Scene,
      Scenes: { Events: { SHUTDOWN: "shutdown" } },
    },
  };
});

import { GameShell } from "../../shell/GameShell";
import { spaceShooterGame } from "./index";
import type { SpaceShooterScene } from "./scene";

function mount(): { shell: GameShell; scene: SpaceShooterScene } {
  const shell = new GameShell({
    title: spaceShooterGame.meta.name,
    chips: spaceShooterGame.meta.hud?.map((chip) => ({
      key: chip.key,
      label: chip.label,
      value: chip.initial,
    })),
    pad: spaceShooterGame.meta.pad ?? null,
  });
  const game = spaceShooterGame.create({ shell });
  const scene = game.scenes[0] as SpaceShooterScene;
  scene.create();
  return { shell, scene };
}

function startMode(scene: SpaceShooterScene, id: "solo" | "duel"): void {
  scene.menuData().actions.find((action) => action.id === id)?.onSelect?.();
}

function tick(scene: SpaceShooterScene, frames: number): void {
  for (let i = 0; i < frames; i += 1) scene.update(i * 16, 16);
}

describe("space-shooter scene", () => {
  beforeEach(() => localStorage.clear());

  it("mounts the play route pieces and starts a solo sector", () => {
    const { shell, scene } = mount();
    expect(scene.menuData().actions.some((action) => action.id === "solo")).toBe(true);
    startMode(scene, "solo");
    tick(scene, 180);
    expect(scene.session.state.players).toHaveLength(1);
    expect(shell.root.querySelector("[data-shell-stage]")).not.toBeNull();
    shell.destroy();
  });

  it("runs the cheat and result dialogs", () => {
    const { shell, scene } = mount();
    startMode(scene, "solo");
    scene.cheatSkip();
    expect(shell.isDialogOpen("result")).toBe(true);
    scene.restartLevel();
    expect(shell.isDialogOpen("result")).toBe(false);
    scene.toggleCheat("god");
    expect(scene.cheats.god).toBe(true);
    scene.toggleHelp();
    expect(shell.isDialogOpen("help")).toBe(true);
    shell.hideDialog("help");
    shell.destroy();
  });

  it("opens the Guide from the main menu with enemy stats and skills", () => {
    const { shell, scene } = mount();
    const action = scene.menuData().actions.find((item) => item.id === "guide");
    expect(action?.keepOpen).toBe(true);
    action?.onSelect?.();
    expect(shell.isDialogOpen("help")).toBe(true);
    const text = shell.root.textContent ?? "";
    expect(text).toContain("Drone");
    expect(text).toContain("Flagship");
    expect(text).toContain("Player skills");
    shell.hideDialog("help");
    expect(shell.isDialogOpen("help")).toBe(false);
    shell.destroy();
  });

  it("switches to VS Bot and mounts an endless flagship sector", () => {
    const { shell, scene } = mount();
    startMode(scene, "duel");
    expect(scene.session.mode).toBe("duel");
    expect(scene.session.state.players).toHaveLength(2);
    tick(scene, 30);
    scene.loadLevel(110);
    tick(scene, 180);
    expect(scene.session.state.levelType).toBe("boss");
    expect(scene.session.state.boss).not.toBeNull();
    shell.destroy();
  });
});
