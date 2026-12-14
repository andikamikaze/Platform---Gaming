// @vitest-environment happy-dom
import { beforeEach, describe, expect, it, vi } from "vitest";

// happy-dom has no canvas, so Phaser is replaced by tiny drawing stubs. This
// exercises the scene's mount, layout, render and dialog code paths without a
// renderer, covering the #/play/airplane-combat wiring.
vi.mock("phaser", () => {
  class Stub {
    clear(): this { return this; }
    fillGradientStyle(): this { return this; }
    fillStyle(): this { return this; }
    fillRect(): this { return this; }
    fillCircle(): this { return this; }
    fillEllipse(): this { return this; }
    fillTriangle(): this { return this; }
    strokeRect(): this { return this; }
    strokeCircle(): this { return this; }
    strokeEllipse(): this { return this; }
    lineStyle(): this { return this; }
    lineBetween(): this { return this; }
    beginPath(): this { return this; }
    moveTo(): this { return this; }
    lineTo(): this { return this; }
    closePath(): this { return this; }
    fillPath(): this { return this; }
    strokePath(): this { return this; }
    setOrigin(): this { return this; }
    setDepth(): this { return this; }
    setAlpha(): this { return this; }
    setText(): this { return this; }
    setColor(): this { return this; }
    setFontSize(): this { return this; }
    setPosition(): this { return this; }
    setSize(): this { return this; }
    setVisible(): this { return this; }
  }

  class CanvasTextureStub {
    context = {
      fillStyle: "#000000",
      fillRect: (..._args: unknown[]): void => undefined,
    };
    refresh(): this { return this; }
  }

  class Scene {
    add = {
      graphics: () => new Stub(),
      text: () => new Stub(),
      tileSprite: () => new Stub(),
    };
    textures = {
      exists: (): boolean => false,
      createCanvas: (): CanvasTextureStub => new CanvasTextureStub(),
    };
    scale = { width: 800, height: 600, on: () => undefined, off: () => undefined };
    input = {
      keyboard: { on: () => undefined, off: () => undefined },
      mouse: { disableContextMenu: () => undefined },
      on: () => undefined,
      off: () => undefined,
    };
    cameras = { main: { setBackgroundColor: () => undefined, setScroll: () => undefined } };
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
import { airplaneCombatGame } from "./index";
import type { AirplaneCombatScene } from "./scene";

function mount(): { shell: GameShell; scene: AirplaneCombatScene } {
  const shell = new GameShell({
    title: airplaneCombatGame.meta.name,
    chips: airplaneCombatGame.meta.hud?.map((chip) => ({
      key: chip.key,
      label: chip.label,
      value: chip.initial,
    })),
    pad: airplaneCombatGame.meta.pad ?? null,
  });
  const game = airplaneCombatGame.create({ shell });
  const scene = game.scenes[0] as AirplaneCombatScene;
  scene.create();
  return { shell, scene };
}

function clickDialog(shell: GameShell, label: string): void {
  const button = [...shell.root.querySelectorAll("button")].find((node) => node.textContent?.trim() === label);
  if (!button) throw new Error(`Dialog button "${label}" not found.`);
  button.click();
}

function tick(scene: AirplaneCombatScene, frames: number): void {
  for (let i = 0; i < frames; i += 1) scene.update(i * 16, 16);
}

describe("airplane-combat scene", () => {
  beforeEach(() => localStorage.clear());

  it("mounts the hangar and launches a mission", () => {
    const { shell, scene } = mount();
    expect(shell.isDialogOpen("hangar")).toBe(true);
    clickDialog(shell, "Launch");
    expect(shell.isDialogOpen("hangar")).toBe(false);
    tick(scene, 260);
    expect(scene.session.state.phase).not.toBe("select");
    expect(shell.root.querySelector("[data-shell-stage]")).not.toBeNull();
    shell.destroy();
  });

  it("selects an aircraft from the hangar grid", () => {
    const { shell, scene } = mount();
    expect(scene.session.player?.veh).toBe("fighter");
    const button = [...shell.root.querySelectorAll("button")].find((node) =>
      node.textContent?.includes("Wild Weasel"),
    );
    if (!button) throw new Error("craft button not found");
    button.click();
    expect(scene.session.player?.veh).toBe("weasel");
    shell.destroy();
  });

  it("opens help, cheats and the enemy fleet", () => {
    const { shell, scene } = mount();
    scene.toggleHelp();
    expect(shell.isDialogOpen("help")).toBe(true);
    shell.hideDialog("help");
    scene.toggleCheats();
    expect(shell.isDialogOpen("cheats")).toBe(true);
    shell.hideDialog("cheats");
    clickDialog(shell, "Enemy fleet");
    expect(shell.isDialogOpen("enemy")).toBe(true);
    shell.destroy();
  });

  it("runs the clear result flow through the clear-wave cheat", () => {
    const { shell, scene } = mount();
    clickDialog(shell, "Launch");
    tick(scene, 260);
    scene.session.cheatAction("clear");
    expect(shell.isDialogOpen("result")).toBe(true);
    clickDialog(shell, "Next mission");
    expect(shell.isDialogOpen("result")).toBe(false);
    expect(scene.session.levelIndex).toBeGreaterThan(1);
    shell.destroy();
  });

  it("restarts and toggles cheats without errors", () => {
    const { shell, scene } = mount();
    clickDialog(shell, "Launch");
    tick(scene, 40);
    scene.session.toggleCheat("god");
    expect(scene.session.cheats.god).toBe(true);
    scene.restartLevel();
    expect(scene.session.state.phase).toBe("takeoff");
    scene.setPaused(true);
    scene.setPaused(false);
    shell.destroy();
  });
});
