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

function clickButton(shell: GameShell, label: string): void {
  const button = [...shell.root.querySelectorAll("button")].find((node) => node.textContent?.trim() === label);
  if (!button) throw new Error(`Dialog button "${label}" not found.`);
  button.click();
}

function pressKey(scene: ShipCombatScene, code: string): void {
  const handler = scene as unknown as { handleKeyDown(event: KeyboardEvent): void };
  handler.handleKeyDown(new KeyboardEvent("keydown", { code }));
}

function tick(scene: ShipCombatScene, frames: number): void {
  for (let i = 0; i < frames; i += 1) scene.update(i * 16, 16);
}

describe("ship-combat scene", () => {
  beforeEach(() => localStorage.clear());

  it("mounts the shipyard and sets sail", () => {
    const { shell, scene } = mount();
    expect(shell.isDialogOpen("shipyard")).toBe(true);
    expect(shell.root.querySelectorAll(".craft-row")).toHaveLength(5);
    clickButton(shell, "Set sail");
    expect(shell.isDialogOpen("shipyard")).toBe(false);
    tick(scene, 200);
    expect(scene.session.state.phase).toBe("battle");
    expect(shell.root.querySelector("[data-shell-stage]")).not.toBeNull();
    shell.destroy();
  });

  it("selects a ship from the shipyard table", () => {
    const { shell, scene } = mount();
    expect(scene.session.ship).toBe("frigate");
    const row = [...shell.root.querySelectorAll(".craft-row")].find((node) =>
      node.textContent?.includes("Aircraft Carrier"),
    );
    if (!row) throw new Error("ship row not found");
    row.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    expect(scene.session.ship).toBe("carrier");
    expect(shell.isDialogOpen("shipyard")).toBe(true);
    expect(shell.root.querySelector(".craft-note")?.textContent).toContain("Aircraft Carrier");
    clickButton(shell, "Set sail");
    expect(scene.session.state.players[0]?.ship).toBe("carrier");
    shell.destroy();
  });

  it("picks a ship with number keys and launches with Enter", () => {
    const { shell, scene } = mount();
    pressKey(scene, "Digit4");
    expect(scene.session.ship).toBe("lsd");
    expect(shell.isDialogOpen("shipyard")).toBe(true);
    pressKey(scene, "Enter");
    expect(shell.isDialogOpen("shipyard")).toBe(false);
    expect(scene.session.state.players[0]?.ship).toBe("lsd");
    shell.destroy();
  });

  it("fires the special with Shift as well as X", () => {
    const { shell, scene } = mount();
    clickButton(shell, "Set sail");
    tick(scene, 200);
    pressKey(scene, "ShiftLeft");
    expect(scene.session.state.players[0]?.sCd).toBeGreaterThan(0);
    shell.destroy();
  });

  it("opens help, cheats and the raider fleet", () => {
    const { shell, scene } = mount();
    scene.toggleHelp();
    expect(shell.isDialogOpen("help")).toBe(true);
    shell.hideDialog("help");
    scene.toggleCheats();
    expect(shell.isDialogOpen("cheats")).toBe(true);
    shell.hideDialog("cheats");
    clickButton(shell, "Raider fleet");
    expect(shell.isDialogOpen("enemy")).toBe(true);
    clickButton(shell, "Back to shipyard");
    expect(shell.isDialogOpen("shipyard")).toBe(true);
    shell.destroy();
  });

  it("runs the result flow and returns to the shipyard", () => {
    const { shell, scene } = mount();
    clickButton(shell, "Set sail");
    tick(scene, 200);
    scene.cheatSkip();
    expect(shell.isDialogOpen("result")).toBe(true);
    clickButton(shell, "Change ship");
    expect(shell.isDialogOpen("result")).toBe(false);
    expect(shell.isDialogOpen("shipyard")).toBe(true);
    shell.destroy();
  });

  it("restarts and toggles cheats without errors", () => {
    const { shell, scene } = mount();
    clickButton(shell, "Set sail");
    tick(scene, 40);
    scene.toggleCheat("god");
    expect(scene.cheats.god).toBe(true);
    scene.restartLevel();
    expect(scene.session.state.phase).toBe("sailing");
    scene.setPaused(true);
    scene.setPaused(false);
    shell.destroy();
  });
});
