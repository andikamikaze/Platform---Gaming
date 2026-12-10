// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from "vitest";
import { GameShell, type GameShellOptions } from "./GameShell";

const mounted: GameShell[] = [];

function mount(options: Partial<GameShellOptions> = {}): GameShell {
  const shell = new GameShell({ title: "Test game", ...options });
  document.body.append(shell.root);
  mounted.push(shell);
  return shell;
}

afterEach(() => {
  for (const shell of mounted.splice(0)) shell.destroy();
});

describe("GameShell privacy shield", () => {
  it("passes straight through when hidden info is off", () => {
    const shell = mount({ hiddenInfo: false });
    const ready = vi.fn();
    shell.passTurn("Player 2", ready);
    expect(ready).toHaveBeenCalledOnce();
    expect(shell.isPassDeviceOpen()).toBe(false);
  });

  it("waits for Ready when hidden info is on", () => {
    const shell = mount({ hiddenInfo: true });
    const ready = vi.fn();
    shell.passTurn("Player 2", ready);
    expect(shell.isPassDeviceOpen()).toBe(true);
    expect(ready).not.toHaveBeenCalled();

    shell.root.querySelector<HTMLButtonElement>("[data-pass-ready]")?.click();
    expect(ready).toHaveBeenCalledOnce();
    expect(shell.isPassDeviceOpen()).toBe(false);
  });

  it("cancels the shield with Escape instead of pausing", () => {
    const shell = mount({ hiddenInfo: true });
    const cancel = vi.fn();
    shell.showPassDevice({ nextPlayer: "Player 3", onCancel: cancel });

    window.dispatchEvent(new KeyboardEvent("keydown", { code: "Escape", key: "Escape" }));
    expect(cancel).toHaveBeenCalledOnce();
    expect(shell.isPassDeviceOpen()).toBe(false);
    expect(shell.isPaused()).toBe(false);
  });

  it("toggles pause with Escape outside the shield", () => {
    const shell = mount();
    window.dispatchEvent(new KeyboardEvent("keydown", { code: "Escape", key: "Escape" }));
    expect(shell.isPaused()).toBe(true);
    window.dispatchEvent(new KeyboardEvent("keydown", { code: "Escape", key: "Escape" }));
    expect(shell.isPaused()).toBe(false);
  });
});

describe("GameShell multiplayer pads", () => {
  it("renders one pad per split-screen seat", () => {
    const two = mount({ layout: "split2", pad: { dpad: true } });
    expect(two.root.querySelectorAll(".shell-pad")).toHaveLength(2);

    const four = mount({ layout: "split4", pad: { dpad: true } });
    expect(four.root.querySelectorAll(".shell-pad")).toHaveLength(4);
  });

  it("keeps one shared pad for hotseat and follows the active seat", () => {
    const shell = mount({ layout: "hotseat", playerCount: 4, pad: { dpad: true } });
    expect(shell.root.querySelectorAll(".shell-pad")).toHaveLength(1);

    shell.setActiveSeat(2);
    const left = shell.root.querySelector<HTMLButtonElement>('.shell-pad [data-control="left"]');
    left?.dispatchEvent(new Event("pointerdown", { bubbles: true }));

    expect(shell.isControlDown(2, "left")).toBe(true);
    expect(shell.isControlDown(0, "left")).toBe(false);

    window.dispatchEvent(new Event("pointerup"));
    expect(shell.isControlDown(2, "left")).toBe(false);
  });

  it("exposes an action press edge exactly once", () => {
    const shell = mount({ pad: { dpad: true, actions: [{ id: "a", label: "A" }] } });
    const button = shell.root.querySelector<HTMLButtonElement>('.shell-pad [data-control="a"]');
    button?.dispatchEvent(new Event("pointerdown", { bubbles: true }));

    expect(shell.consumePress(0, "a")).toBe(true);
    expect(shell.consumePress(0, "a")).toBe(false);
    expect(shell.isControlDown(0, "a")).toBe(true);

    window.dispatchEvent(new Event("pointerup"));
    expect(shell.isControlDown(0, "a")).toBe(false);
  });

  it("releases held controls when the game pauses", () => {
    const shell = mount({ pad: { dpad: true } });
    const up = shell.root.querySelector<HTMLButtonElement>('.shell-pad [data-control="up"]');
    up?.dispatchEvent(new Event("pointerdown", { bubbles: true }));
    expect(shell.isControlDown(0, "up")).toBe(true);

    shell.setPaused(true);
    expect(shell.isControlDown(0, "up")).toBe(false);
  });
});
