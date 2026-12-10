// @vitest-environment happy-dom
import { beforeEach, describe, expect, it, vi } from "vitest";

// happy-dom has no canvas, so Phaser is replaced by tiny drawing stubs. This
// exercises the scene's mount, layout, render and dialog code paths without a
// renderer, covering the #/play/ship-combat wiring.
vi.mock("phaser", () => {
  class Stub {
    clear(): this { return this; }
    fillStyle(): this { return this; }
    fillGradientStyle(): this { return this; }
    fillRect(): this { return this; }
    fillCircle(): this { return this; }
    fillTriangle(): this { return this; }
    fillEllipse(): this { return this; }
    strokeEllipse(): this { return this; }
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
    arc(): this { return this; }
    setOrigin(): this { return this; }
    setAlpha(): this { return this; }
    setText(): this { return this; }
    setFontSize(): this { return this; }
    setPosition(): this { return this; }
    setVisible(): this { return this; }
  }

  class Scene {
    add = { graphics: () => new Stub(), text: () => new Stub() };
    scale = { width: 900, height: 600, on: () => undefined, off: () => undefined };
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
import { shipCombatGame } from "./index";
import type { ShipCombatScene } from "./scene";

function mount(): { shell: GameShell; scene: ShipCombatScene } {
  const shell = new GameShell({
    title: shipCombatGame.meta.name,
    chips: shipCombatGame.meta.hud?.map((chip) => ({
      key: chip.key,
      label: chip.label,
      value: chip.initial,
    })),
    pad: shipCombatGame.meta.pad ?? null,
  });
  const game = shipCombatGame.create({ shell });
  const scene = game.scenes[0] as ShipCombatScene;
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

function tick(scene: ShipCombatScene, frames: number): void {
  for (let i = 0; i < frames; i += 1) scene.update(i * 16, 16);
}

describe("ship-combat scene", () => {
  beforeEach(() => localStorage.clear());

  it("mounts the play route pieces and sets sail", () => {
    const { shell, scene } = mount();
    expect(shell.isDialogOpen("start")).toBe(true);
    clickDialog(shell, "Set sail");
    expect(shell.isDialogOpen("start")).toBe(false);
    tick(scene, 200);
    expect(scene.session.state.phase).toBe("battle");
    expect(shell.root.querySelector("[data-shell-stage]")).not.toBeNull();
    shell.destroy();
  });

  it("runs the cheat and result dialogs", () => {
    const { shell, scene } = mount();
    clickDialog(shell, "Set sail");
    tick(scene, 200);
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

  it("opens the ship picker with all five hulls", () => {
    const { shell, scene } = mount();
    const buttons = [...shell.root.querySelectorAll("button")].map((node) => node.textContent ?? "");
    expect(buttons.some((text) => text.includes("Frigate"))).toBe(true);
    expect(buttons.some((text) => text.includes("Aircraft Carrier"))).toBe(true);
    scene.toggleCheats();
    expect(shell.isDialogOpen("cheats")).toBe(true);
    shell.destroy();
  });
});
