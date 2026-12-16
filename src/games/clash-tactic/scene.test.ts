// @vitest-environment happy-dom
import { describe, expect, it, vi } from "vitest";

// happy-dom has no canvas, so Phaser is replaced by tiny drawing stubs. This
// exercises the scene's create/render/input code paths without booting Phaser.
vi.mock("phaser", () => {
  class Stub {
    visible = true;
    alpha = 1;
    text = "";

    setDepth(): this { return this; }
    setOrigin(): this { return this; }
    setAlpha(value = 1): this { this.alpha = value; return this; }
    setScale(): this { return this; }
    setPosition(): this { return this; }
    setText(value = ""): this { this.text = value; return this; }
    setY(): this { return this; }
    setStrokeStyle(): this { return this; }
    setFillStyle(): this { return this; }
    fillStyle(): this { return this; }
    fillRect(): this { return this; }
    setSize(): this { return this; }
    setVisible(value = true): this { this.visible = value; return this; }
    setColor(): this { return this; }
    setFontSize(): this { return this; }
    setInteractive(): this { return this; }
    on(): this { return this; }
    add(): this { return this; }
    removeAll(): this { return this; }
    destroy(): void {}
    clear(): void {}
  }

  class Scene {
    add = {
      graphics: () => new Stub(),
      container: () => new Stub(),
      text: () => new Stub(),
      rectangle: () => new Stub(),
      circle: () => new Stub(),
      tileSprite: () => new Stub(),
    };
    textures = {
      exists: () => false,
      createCanvas: () => ({
        context: { fillStyle: "", fillRect: () => undefined },
        refresh: () => undefined,
      }),
    };
    tweens = { add: () => ({ stop: () => undefined }), killAll: () => undefined };
    scale = { width: 900, height: 640, on: () => undefined, off: () => undefined };
    keyboardHandlers = new Map<string, { handler: (event: unknown) => void; context: unknown }>();
    input = {
      keyboard: {
        on: (event: string, handler: (event: unknown) => void, context: unknown) => {
          this.keyboardHandlers.set(event, { handler, context });
        },
        off: () => undefined,
        fire: (event: unknown) => {
          const entry = this.keyboardHandlers.get("keydown");
          entry?.handler.call(entry.context, event);
        },
      },
      on: () => undefined,
      off: () => undefined,
      mouse: { disableContextMenu: () => undefined },
    };
    cameras = { main: { setBackgroundColor: () => undefined, shake: () => undefined } };
    events = { once: () => undefined };
    scene = { pause: () => undefined, resume: () => undefined };
    time = { delayedCall: () => ({ remove: () => undefined }) };

    constructor(_key?: string) {}
  }

  return {
    default: {
      Scene,
      Scenes: { Events: { SHUTDOWN: "shutdown" } },
      Math: { Clamp: (value: number, min: number, max: number) => Math.max(min, Math.min(max, value)) },
    },
  };
});

import { GameShell } from "../../shell/GameShell";
import { clashTacticGame } from "./index";
import type { ClashTacticScene } from "./scene";

describe("clash-tactic scene", () => {
  it("creates, renders, plays, cheats and pauses without a canvas", () => {
    const shell = new GameShell({
      title: clashTacticGame.meta.name,
      chips: clashTacticGame.meta.hud?.map((chip) => ({
        key: chip.key,
        label: chip.label,
        value: chip.initial,
      })),
      pad: clashTacticGame.meta.pad ?? null,
    });
    const game = clashTacticGame.create({ shell });
    const scene = game.scenes[0] as ClashTacticScene | undefined;
    expect(scene).toBeDefined();
    if (!scene) return;

    scene.create();
    scene.update(0, 16);

    const keyboard = scene.input.keyboard as unknown as { fire: (event: unknown) => void };
    const press = (code: string, extra: Record<string, unknown> = {}): void =>
      keyboard.fire({ code, preventDefault: () => undefined, ...extra });

    press("KeyQ");
    press("KeyI");
    press("KeyX");
    press("KeyR");
    scene.update(16, 16);

    // End deploy, let the battle timer expire, then the next deploy round starts.
    press("Space");
    scene.update(32, 2500);
    scene.update(48, 16);

    game.cheats?.();
    expect(shell.isDialogOpen("cheats")).toBe(true);
    const damage = [...shell.root.querySelectorAll("button")].find(
      (button) => button.textContent === "Damage Enemy",
    );
    damage?.click();
    expect(shell.isDialogOpen("result")).toBe(true);
    shell.hideDialog("result");

    // Touch pad action reaches the scene through the shell.
    const deploy = shell.root.querySelector<HTMLButtonElement>('[data-control="deploy"]');
    deploy?.dispatchEvent(new Event("pointerdown", { bubbles: true }));
    scene.update(64, 16);

    game.help?.();
    expect(shell.isDialogOpen("help")).toBe(true);
    shell.hideDialog("help");

    game.pause?.(true);
    game.pause?.(false);
    game.restart?.();
    scene.hint();
    scene.nextLevel();
    scene.prevLevel();
    game.destroy();
    shell.destroy();
  });
});
