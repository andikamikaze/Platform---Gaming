// @vitest-environment happy-dom
import { beforeEach, describe, expect, it, vi } from "vitest";

// happy-dom has no canvas, so Phaser is replaced by tiny drawing stubs. This
// exercises the scene's mount, layout, render, input and dialog code paths
// without a renderer.
vi.mock("phaser", () => {
  class Stub {
    alpha = 1;
    add(): this {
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
    removeAll(): this {
      return this;
    }
    restore(): this {
      return this;
    }
    rotateCanvas(): this {
      return this;
    }
    save(): this {
      return this;
    }
    setAlpha(): this {
      return this;
    }
    setColor(): this {
      return this;
    }
    setOrigin(): this {
      return this;
    }
    setPosition(): this {
      return this;
    }
    setScale(): this {
      return this;
    }
    setText(): this {
      return this;
    }
    setVisible(): this {
      return this;
    }
    strokeCircle(): this {
      return this;
    }
    strokePath(): this {
      return this;
    }
    strokeRoundedRect(): this {
      return this;
    }
    translateCanvas(): this {
      return this;
    }
  }

  class Scene {
    add = {
      container: () => new Stub(),
      graphics: () => new Stub(),
      text: () => new Stub(),
    };
    scale = { width: 800, height: 600, on: () => undefined, off: () => undefined };
    input = {
      keyboard: { on: () => undefined, off: () => undefined },
      on: () => undefined,
      off: () => undefined,
    };
    cameras = { main: { setBackgroundColor: () => undefined } };
    events = { once: () => undefined };
    scene = { pause: () => undefined, resume: () => undefined };
    time = { delayedCall: () => undefined };
  }

  return {
    default: {
      Scene,
      Display: { Color: { GetColor: () => 0 } },
      Scenes: { Events: { SHUTDOWN: "shutdown" } },
    },
  };
});

import { GameShell } from "../../shell/GameShell";
import { slotCarsGame } from "./index";
import type { SlotCarsScene } from "./scene";

function mount(): { shell: GameShell; scene: SlotCarsScene; game: ReturnType<typeof slotCarsGame.create> } {
  const shell = new GameShell({
    title: slotCarsGame.meta.name,
    chips: slotCarsGame.meta.hud?.map((chip) => ({
      key: chip.key,
      label: chip.label,
      value: chip.initial,
    })),
    pad: slotCarsGame.meta.pad ?? null,
  });
  const game = slotCarsGame.create({ shell });
  const scene = game.scenes[0] as SlotCarsScene;
  scene.create();
  return { shell, scene, game };
}

function chip(shell: GameShell, label: string): string {
  const chips = [...shell.root.querySelectorAll(".shell-chip")];
  const found = chips.find((node) => node.querySelector(".shell-chip-label")?.textContent === label);
  return found?.querySelector("b")?.textContent ?? "";
}

describe("slot-cars scene", () => {
  beforeEach(() => localStorage.clear());

  it("mounts, opens the campaign dialog and ticks without a canvas", () => {
    const { shell, scene, game } = mount();
    expect(shell.isDialogOpen("levels")).toBe(true);
    for (let step = 0; step < 60; step += 1) scene.update(step * 16, 16);
    game.pause?.(true);
    game.pause?.(false);
    game.restart?.();
    for (let step = 0; step < 60; step += 1) scene.update(step * 16, 16);
    expect(shell.root.querySelector("[data-shell-stage]")).not.toBeNull();
    shell.destroy();
  });

  it("starts a race from the level dialog and runs the countdown", () => {
    const { shell, scene } = mount();
    const start = [...shell.root.querySelectorAll("button")].find(
      (button) => button.textContent === "Start race",
    );
    expect(start).toBeDefined();
    start?.click();
    expect(chip(shell, "STATUS")).toBe("Set…");
    for (let step = 0; step < 220; step += 1) scene.update(step * 16, 16);
    expect(chip(shell, "STATUS")).toBe("Racing");
    shell.destroy();
  });

  it("opens help and cheats dialogs from the game definition", () => {
    const { shell, game } = mount();
    game.help?.();
    expect(shell.isDialogOpen("help")).toBe(true);
    shell.hideDialog("help");
    game.cheats?.();
    expect(shell.isDialogOpen("cheats")).toBe(true);
    shell.destroy();
  });
});
