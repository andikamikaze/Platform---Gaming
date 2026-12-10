// @vitest-environment happy-dom
import { beforeEach, describe, expect, it, vi } from "vitest";

// happy-dom has no canvas, so Phaser is replaced by tiny drawing stubs. This
// exercises the scene's mount, layout, render and dialog code paths without a
// renderer, covering the #/play/space-invaders wiring.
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
import { spaceInvadersGame } from "./index";
import type { SpaceInvadersScene } from "./scene";

function mount(): { shell: GameShell; scene: SpaceInvadersScene } {
  const shell = new GameShell({
    title: spaceInvadersGame.meta.name,
    chips: spaceInvadersGame.meta.hud?.map((chip) => ({
      key: chip.key,
      label: chip.label,
      value: chip.initial,
    })),
    pad: spaceInvadersGame.meta.pad ?? null,
  });
  const game = spaceInvadersGame.create({ shell });
  const scene = game.scenes[0] as SpaceInvadersScene;
  scene.create();
  return { shell, scene };
}

function clickDialog(shell: GameShell, label: string): void {
  const button = [...shell.root.querySelectorAll("button")].find(
    (node) => node.textContent?.trim() === label,
  );
  if (!button) throw new Error(`Dialog button "${label}" not found.`);
  button.click();
}

function tick(scene: SpaceInvadersScene, frames: number): void {
  for (let i = 0; i < frames; i += 1) scene.update(i * 16, 16);
}

describe("space-invaders scene", () => {
  beforeEach(() => localStorage.clear());

  it("mounts the play route pieces and starts a solo campaign", () => {
    const { shell, scene } = mount();
    expect(shell.isDialogOpen("start")).toBe(true);
    clickDialog(shell, "Solo campaign");
    expect(shell.isDialogOpen("start")).toBe(false);
    tick(scene, 180);
    expect(scene.session.mode).toBe("solo");
    expect(scene.session.state.phase).not.toBe("over");
    expect(shell.root.querySelector("[data-shell-stage]")).not.toBeNull();
    expect(shell.root.querySelector("[data-control='fire']")).not.toBeNull();
    shell.destroy();
  });

  it("runs the cheat, help and result dialogs", () => {
    const { shell, scene } = mount();
    clickDialog(shell, "Solo campaign");
    scene.toggleCheat("god");
    expect(scene.cheats.god).toBe(true);
    scene.toggleHelp();
    expect(shell.isDialogOpen("help")).toBe(true);
    shell.hideDialog("help");

    const state = scene.session.state;
    state.phase = "over";
    state.winner = -1;
    state.reason = "Test over.";
    tick(scene, 1);
    expect(shell.isDialogOpen("result")).toBe(true);
    scene.restartLevel();
    expect(shell.isDialogOpen("result")).toBe(false);
    shell.destroy();
  });

  it("switches to VS Bot and loads an endless formation", () => {
    const { shell, scene } = mount();
    clickDialog(shell, "VS Bot");
    expect(scene.session.mode).toBe("bot");
    tick(scene, 30);
    scene.loadLevel(110);
    tick(scene, 180);
    expect(scene.session.levelIndex).toBe(110);
    expect(scene.session.endless).toBe(true);
    expect(scene.session.state.lvl.count).toBeGreaterThan(0);
    shell.destroy();
  });
});
