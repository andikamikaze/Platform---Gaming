// @vitest-environment happy-dom
import { beforeEach, describe, expect, it, vi } from "vitest";

// happy-dom has no canvas, so Phaser is replaced by tiny drawing stubs. This
// exercises the scene's mount, layout, render and dialog code paths without a
// renderer.
vi.mock("phaser", () => {
  const methods = [
    "clear",
    "fillStyle",
    "fillRect",
    "fillCircle",
    "fillTriangle",
    "fillEllipse",
    "fillRoundedRect",
    "lineStyle",
    "lineBetween",
    "strokeRect",
    "strokeCircle",
    "strokeRoundedRect",
    "beginPath",
    "arc",
    "strokePath",
    "setOrigin",
    "setAlpha",
    "setText",
    "setColor",
    "setPosition",
    "setVisible",
    "setScale",
    "setMask",
    "createGeometryMask",
    "destroy",
    "add",
  ] as const;

  class Stub {
    [key: string]: unknown;
    constructor() {
      for (const name of methods) this[name] = () => this;
    }
  }

  class Scene {
    add = {
      container: () => new Stub(),
      graphics: () => new Stub(),
      text: () => new Stub(),
    };
    make = {
      graphics: () => new Stub(),
    };
    scale = { width: 960, height: 540, on: () => undefined, off: () => undefined };
    input = {
      on: () => undefined,
      off: () => undefined,
      keyboard: { on: () => undefined, off: () => undefined },
      mouse: { disableContextMenu: () => undefined },
    };
    cameras = { main: { setBackgroundColor: () => undefined } };
    events = { once: () => undefined };
    scene = { pause: () => undefined, resume: () => undefined };
    tweens = { add: () => ({ stop: () => undefined }) };
    time = {
      delayedCall: (_delay: number, callback: () => void) => {
        callback();
        return {};
      },
    };
  }

  return {
    default: {
      Scene,
      Scenes: { Events: { SHUTDOWN: "shutdown" } },
    },
  };
});

import { GameShell } from "../../shell/GameShell";
import { catVsDogGame } from "./index";
import type { CatVsDogScene } from "./scene";

function mount(): {
  shell: GameShell;
  scene: CatVsDogScene;
  game: ReturnType<typeof catVsDogGame.create>;
} {
  const shell = new GameShell({
    title: catVsDogGame.meta.name,
    chips: catVsDogGame.meta.hud?.map((chip) => ({
      key: chip.key,
      label: chip.label,
      value: chip.initial,
    })),
    pad: catVsDogGame.meta.pad ?? null,
  });
  const game = catVsDogGame.create({ shell });
  const scene = game.scenes[0] as CatVsDogScene;
  scene.create();
  return { shell, scene, game };
}

function tick(scene: CatVsDogScene, frames: number): void {
  for (let step = 0; step < frames; step += 1) scene.update(step * 16, 16);
}

function clickButton(shell: GameShell, label: string): void {
  const button = [...shell.root.querySelectorAll("button")].find(
    (node) => node.textContent?.trim() === label,
  );
  button?.click();
}

describe("cat-vs-dog scene", () => {
  beforeEach(() => localStorage.clear());

  it("mounts, picks a fighter and plays a shot without a canvas", () => {
    const { shell, scene, game } = mount();
    // Level 1 leaves the character choice open.
    expect(shell.isDialogOpen("pick")).toBe(true);
    clickButton(shell, "Cat");
    expect(shell.isDialogOpen("pick")).toBe(false);
    expect(scene.session.state.phase).toBe("aim");

    tick(scene, 12);
    scene.session.autoAim();
    scene.session.throwNow();
    tick(scene, 320);

    expect(scene.session.playerThrows).toBe(1);
    expect(shell.root.querySelectorAll(".shell-chip b").length).toBeGreaterThan(0);

    game.help?.();
    expect(shell.isDialogOpen("help")).toBe(true);
    shell.hideDialog("help");
    game.cheats?.();
    expect(shell.isDialogOpen("cheats")).toBe(true);
    shell.hideDialog("cheats");
    game.pause?.(true);
    game.pause?.(false);
    game.restart?.();
    expect(shell.isDialogOpen("result")).toBe(false);
    shell.destroy();
  });

  it("opens the result dialog when the duel ends", () => {
    const { shell, scene } = mount();
    clickButton(shell, "Cat");
    scene.session.cheats.ohko = true;
    scene.session.autoAim();
    scene.session.throwNow();
    tick(scene, 400);

    expect(scene.session.state.phase).toBe("over");
    expect(scene.session.state.winner).toBe(scene.session.playerSide);
    expect(shell.isDialogOpen("result")).toBe(true);

    clickButton(shell, "Next level");
    expect(shell.isDialogOpen("result")).toBe(false);
    expect(scene.session.levelIndex).toBe(2);
    shell.destroy();
  });
});
