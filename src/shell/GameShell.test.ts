// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { h } from "../app/dom";
import { progressKey, slotKey } from "../core/stores/saves";
import { GameShell, type GameShellOptions } from "./GameShell";

const mounted: GameShell[] = [];
const originalMatchMedia = window.matchMedia;

beforeEach(() => {
  // Deterministic viewport: the HUD drawer starts closed unless a test says otherwise.
  window.matchMedia = ((query: string) => ({
    matches: false,
    media: query,
    onchange: null,
    addListener: () => undefined,
    removeListener: () => undefined,
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
    dispatchEvent: () => false,
  })) as unknown as typeof window.matchMedia;
});

function mount(options: Partial<GameShellOptions> = {}): GameShell {
  const shell = new GameShell({ title: "Test game", ...options });
  document.body.append(shell.root);
  mounted.push(shell);
  return shell;
}

function buttonByText(root: ParentNode, text: string): HTMLButtonElement | undefined {
  return [...root.querySelectorAll<HTMLButtonElement>("button")].find(
    (button) => button.textContent?.trim() === text,
  );
}

afterEach(() => {
  for (const shell of mounted.splice(0)) shell.destroy();
  window.matchMedia = originalMatchMedia;
});

describe("GameShell generic dialog", () => {
  it("opens as a modal and restores focus on close", () => {
    const shell = mount();
    const opener = h("button", { type: "button" }, "Open");
    document.body.append(opener);
    opener.focus();

    shell.showDialog("draft", { title: "LEVEL UP", body: h("p", { text: "Pick one" }) });
    const card = shell.root.querySelector(".shell-dialog-head")?.closest(".shell-overlay-card");
    expect(card?.getAttribute("role")).toBe("dialog");
    expect(card?.getAttribute("aria-modal")).toBe("true");
    expect(card?.querySelector("h2")?.textContent).toBe("LEVEL UP");

    window.dispatchEvent(new KeyboardEvent("keydown", { code: "Escape", key: "Escape" }));
    expect(shell.isDialogOpen("draft")).toBe(false);
    expect(document.activeElement).toBe(opener);
    opener.remove();
  });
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
    const stick = stubStickBase(shell);
    stick.dispatchEvent(pointerEvent("pointerdown", 1, 0, 60));

    expect(shell.isControlDown(2, "left")).toBe(true);
    expect(shell.isControlDown(0, "left")).toBe(false);

    window.dispatchEvent(pointerEvent("pointerup", 1));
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
    const stick = stubStickBase(shell);
    stick.dispatchEvent(pointerEvent("pointerdown", 2, 60, 0));
    expect(shell.isControlDown(0, "up")).toBe(true);

    shell.setPaused(true);
    expect(shell.isControlDown(0, "up")).toBe(false);
  });

  it("tracks separate touch pointers independently", () => {
    const shell = mount({ pad: { dpad: true, actions: [{ id: "a", label: "A" }] } });
    const stick = stubStickBase(shell);
    const action = shell.root.querySelector<HTMLButtonElement>('.shell-pad [data-control="a"]');

    stick.dispatchEvent(pointerEvent("pointerdown", 1, 0, 60));
    action?.dispatchEvent(pointerEvent("pointerdown", 2));
    expect(shell.isControlDown(0, "left")).toBe(true);
    expect(shell.isControlDown(0, "a")).toBe(true);

    window.dispatchEvent(pointerEvent("pointerup", 1));
    expect(shell.isControlDown(0, "left")).toBe(false);
    expect(shell.isControlDown(0, "a")).toBe(true);

    window.dispatchEvent(pointerEvent("pointerup", 2));
    expect(shell.isControlDown(0, "a")).toBe(false);
  });

  it("releases a held control when pointer capture is lost", () => {
    const shell = mount({ pad: { dpad: true } });
    const stick = stubStickBase(shell);

    stick.dispatchEvent(pointerEvent("pointerdown", 3, 120, 60));
    expect(shell.isControlDown(0, "right")).toBe(true);

    stick.dispatchEvent(pointerEvent("lostpointercapture", 3));
    expect(shell.isControlDown(0, "right")).toBe(false);
  });

  it("drives the stick with arrow keys and releases on keyup", () => {
    const shell = mount({ pad: { dpad: true } });
    const stick = stubStickBase(shell);

    stick.dispatchEvent(new KeyboardEvent("keydown", { code: "ArrowDown", bubbles: true }));
    expect(shell.isControlDown(0, "down")).toBe(true);
    expect(shell.consumePress(0, "down")).toBe(true);

    stick.dispatchEvent(new KeyboardEvent("keyup", { code: "ArrowDown", bubbles: true }));
    expect(shell.isControlDown(0, "down")).toBe(false);
  });

  it("hides the stick when a game opts out but keeps its action buttons", () => {
    const shell = mount({ pad: { dpad: false, actions: [{ id: "hint", label: "Hint" }] } });
    expect(shell.root.querySelector(".shell-stick")).toBeNull();
    expect(shell.root.querySelector('.shell-pad [data-control="hint"]')).not.toBeNull();
  });

  it("hides and restores the whole pad layer", () => {
    const shell = mount({ pad: { dpad: true } });
    const pads = shell.root.querySelector<HTMLElement>("[data-shell-pads]");

    shell.setPadsVisible(false);
    expect(pads?.hidden).toBe(true);

    shell.setPadsVisible(true);
    expect(pads?.hidden).toBe(false);
  });

  it("drops pending press edges when the game pauses", () => {
    const shell = mount({ pad: { dpad: true, actions: [{ id: "a", label: "A" }] } });
    const action = shell.root.querySelector<HTMLButtonElement>('.shell-pad [data-control="a"]');

    action?.dispatchEvent(pointerEvent("pointerdown", 4));
    shell.setPaused(true);
    expect(shell.consumePress(0, "a")).toBe(false);
  });
});

describe("GameShell actions drawer", () => {
  function mountWithActions() {
    const shell = mount();
    const select = vi.fn();
    shell.setActionProvider(() => [
      {
        id: "build",
        label: "Build",
        actions: [{ id: "turret", label: "Turret", hint: "50", onSelect: select }],
      },
      {
        id: "units",
        label: "Units",
        actions: [
          { id: "inf", label: "Infantry", onSelect: vi.fn() },
          { id: "tank", label: "Tank", disabled: true, onSelect: vi.fn() },
        ],
      },
    ]);
    return { shell, select };
  }

  it("only shows the right-edge tab when a game provides actions", () => {
    const shell = mount();
    const tab = shell.root.querySelector<HTMLButtonElement>(".shell-actions-tab");
    expect(tab?.hidden).toBe(true);

    shell.setActionProvider(() => []);
    expect(tab?.hidden).toBe(false);
  });

  it("opens from the right-edge tab and renders sections", () => {
    const { shell } = mountWithActions();
    const tab = shell.root.querySelector<HTMLButtonElement>(".shell-actions-tab");
    const panel = shell.root.querySelector<HTMLElement>(".shell-actions-drawer");

    expect(shell.isActionsOpen()).toBe(false);
    expect(panel?.hidden).toBe(true);

    tab?.click();
    expect(shell.isActionsOpen()).toBe(true);
    expect(panel?.hidden).toBe(false);
    expect(tab?.getAttribute("aria-expanded")).toBe("true");
    expect(shell.root.querySelectorAll(".shell-action-section")).toHaveLength(2);
    expect(shell.root.querySelector('[data-section="build"] .shell-action-item')?.textContent).toContain("Turret");
  });

  it("keeps one accordion section open at a time", () => {
    const { shell } = mountWithActions();
    shell.openActions();
    const heads = [...shell.root.querySelectorAll<HTMLButtonElement>(".shell-action-section-head")];

    expect(heads[0]?.getAttribute("aria-expanded")).toBe("true");
    expect(heads[1]?.getAttribute("aria-expanded")).toBe("false");

    heads[1]?.click();
    expect(heads[0]?.getAttribute("aria-expanded")).toBe("false");
    expect(heads[1]?.getAttribute("aria-expanded")).toBe("true");
  });

  it("runs an action and closes the drawer", () => {
    const { shell, select } = mountWithActions();
    shell.openActions("build");
    shell.root.querySelector<HTMLButtonElement>('[data-action-id="turret"]')?.click();

    expect(select).toHaveBeenCalledOnce();
    expect(shell.isActionsOpen()).toBe(false);
  });

  it("does not run disabled actions", () => {
    const { shell } = mountWithActions();
    shell.openActions("units");
    const tank = shell.root.querySelector<HTMLButtonElement>('[data-action-id="tank"]');
    expect(tank?.disabled).toBe(true);
    tank?.click();
    expect(shell.isActionsOpen()).toBe(true);
  });

  it("closes drawers with Escape before pausing", () => {
    const { shell } = mountWithActions();
    shell.openActions();

    window.dispatchEvent(new KeyboardEvent("keydown", { code: "Escape", key: "Escape" }));
    expect(shell.isActionsOpen()).toBe(false);
    expect(shell.isPaused()).toBe(false);

    shell.setHudOpen(true);
    window.dispatchEvent(new KeyboardEvent("keydown", { code: "Escape", key: "Escape" }));
    expect(shell.isHudOpen()).toBe(false);
    expect(shell.isPaused()).toBe(false);

    window.dispatchEvent(new KeyboardEvent("keydown", { code: "Escape", key: "Escape" }));
    expect(shell.isPaused()).toBe(true);
  });

  it("keeps the actions drawer open on an outside pointer down", () => {
    const { shell } = mountWithActions();
    shell.openActions();
    document.body.dispatchEvent(new Event("pointerdown", { bubbles: true }));
    expect(shell.isActionsOpen()).toBe(true);

    shell.root.querySelector<HTMLButtonElement>(".shell-actions-close")?.click();
    expect(shell.isActionsOpen()).toBe(false);
  });

  it("keeps the HUD stats and game actions drawers mutually exclusive", () => {
    const { shell } = mountWithActions();
    shell.setHudOpen(true);

    shell.openActions();
    expect(shell.isHudOpen()).toBe(false);
    expect(shell.isActionsOpen()).toBe(true);

    shell.setHudOpen(true);
    expect(shell.isActionsOpen()).toBe(false);
    expect(shell.isHudOpen()).toBe(true);
  });

  it("shows an empty state when the provider returns nothing", () => {
    const shell = mount();
    shell.setActionProvider(() => []);
    shell.openActions();
    expect(shell.root.querySelector(".shell-actions-empty")?.textContent).toBe("No actions available.");
  });
});

describe("GameShell HUD drawer", () => {
  it("renders the five header actions and wires Restart", () => {
    const exit = vi.fn();
    const restart = vi.fn();
    const shell = mount({ onExit: exit, onHelp: vi.fn(), onCheats: vi.fn(), onRestart: restart });
    const header = shell.root.querySelector(".shell-header");

    expect(header).not.toBeNull();
    expect(shell.root.querySelector(".shell-back")).toBeNull();
    for (const action of ["help", "cheats", "pause", "restart", "exit"]) {
      expect(header?.querySelector(`[data-action="${action}"]`)).not.toBeNull();
    }
    expect(shell.root.querySelector(".shell-hud-panel [data-action]")).toBeNull();

    header?.querySelector<HTMLButtonElement>('[data-action="restart"]')?.click();
    expect(restart).toHaveBeenCalledOnce();
    header?.querySelector<HTMLButtonElement>('[data-action="exit"]')?.click();
    expect(exit).toHaveBeenCalledOnce();
  });

  it("toggles the drawer from the header button", () => {
    const shell = mount();
    const toggle = shell.root.querySelector<HTMLButtonElement>(".shell-hud-toggle");
    const panel = shell.root.querySelector<HTMLElement>(".shell-hud-panel");

    expect(panel?.hidden).toBe(true);
    expect(toggle?.getAttribute("aria-expanded")).toBe("false");

    toggle?.click();
    expect(panel?.hidden).toBe(false);
    expect(toggle?.getAttribute("aria-expanded")).toBe("true");

    toggle?.click();
    expect(panel?.hidden).toBe(true);
    expect(toggle?.getAttribute("aria-expanded")).toBe("false");
  });

  it("updates chips while the drawer is closed", () => {
    const shell = mount({ chips: [{ key: "score", label: "Score", value: "0" }] });
    expect(shell.isHudOpen()).toBe(false);

    shell.setChip("score", "42");
    expect(shell.root.querySelector(".shell-chip b")?.textContent).toBe("42");
  });

  it("closes the drawer with Escape before pausing", () => {
    const shell = mount();
    shell.setHudOpen(true);

    window.dispatchEvent(new KeyboardEvent("keydown", { code: "Escape", key: "Escape" }));
    expect(shell.isHudOpen()).toBe(false);
    expect(shell.isPaused()).toBe(false);

    window.dispatchEvent(new KeyboardEvent("keydown", { code: "Escape", key: "Escape" }));
    expect(shell.isPaused()).toBe(true);
  });

  it("keeps the HUD drawer open on an outside pointer down", () => {
    const shell = mount();
    shell.setHudOpen(true);

    document.body.dispatchEvent(new Event("pointerdown", { bubbles: true }));
    expect(shell.isHudOpen()).toBe(true);

    shell.root.querySelector<HTMLButtonElement>(".shell-hud-close")?.click();
    expect(shell.isHudOpen()).toBe(false);
  });

  it("stays closed on wide screens so the board keeps the space", () => {
    window.matchMedia = ((query: string) => ({
      matches: true,
      media: query,
      onchange: null,
      addListener: () => undefined,
      removeListener: () => undefined,
      addEventListener: () => undefined,
      removeEventListener: () => undefined,
      dispatchEvent: () => false,
    })) as unknown as typeof window.matchMedia;

    const shell = mount();
    expect(shell.isHudOpen()).toBe(false);
  });
});

describe("GameShell shared help", () => {
  it("renders a legacy help body as a newspaper with a close button in the title bar", () => {
    const shell = mount();
    const body = h(
      "div",
      {},
      h("h3", { text: "Desktop" }),
      h("ul", {}, h("li", { text: "WASD" })),
    );

    shell.showDialog("help", { title: "How to play", body });

    expect(shell.isDialogOpen("help")).toBe(true);
    expect(shell.root.querySelector(".help-book")).not.toBeNull();
    expect(shell.root.querySelector(".help-masthead-title")?.textContent).toBe("Test game");
    expect(shell.root.querySelector(".shell-window-titlebar")?.textContent).toContain("HELP.HLP");
    expect(shell.root.querySelector(".shell-window-close")).not.toBeNull();
    expect(shell.root.querySelector(".help-headline")?.textContent).toBe("Desktop");
    expect(shell.root.querySelector(".help-page-body")?.textContent).toContain("WASD");

    shell.root.querySelector<HTMLButtonElement>(".shell-window-close")?.click();
    expect(shell.isDialogOpen("help")).toBe(false);
  });

  it("accepts structured sections and closes with Escape", () => {
    const shell = mount();
    shell.showHelp({ sections: [{ title: "Rules", items: ["Be nice", "Have fun"] }] });

    expect(shell.root.querySelector(".help-headline")?.textContent).toBe("Rules");
    expect(shell.root.querySelectorAll(".help-page-body li")).toHaveLength(2);

    window.dispatchEvent(new KeyboardEvent("keydown", { code: "Escape", key: "Escape" }));
    expect(shell.isDialogOpen("help")).toBe(false);
    expect(shell.isPaused()).toBe(false);
  });

  it("reuses one help overlay instead of stacking duplicates", () => {
    const shell = mount();
    shell.showDialog("help", { title: "How to play", body: "First" });
    shell.showDialog("help", { title: "How to play", body: "Second" });

    expect(shell.root.querySelectorAll('[data-overlay="dialog-help"]')).toHaveLength(1);
    expect(shell.root.querySelector(".help-page-body")?.textContent).toBe("Second");
  });
});

describe("GameShell shared cheats", () => {
  it("renders the mod menu window and closes from the red title bar button", () => {
    const shell = mount();
    shell.showCheats({
      note: "Local only.",
      sections: [
        {
          id: "world",
          label: "World",
          controls: [
            { kind: "toggle", id: "god", label: "God mode", value: false, onChange: vi.fn() },
          ],
        },
      ],
    });

    expect(shell.isDialogOpen("cheats")).toBe(true);
    expect(shell.root.querySelector(".cheat-menu")).not.toBeNull();
    expect(shell.root.querySelector(".shell-window-titlebar")?.textContent).toContain("CHEATS.CFG");
    expect(shell.root.querySelector(".shell-window-close")).not.toBeNull();
    expect(shell.root.querySelector('[data-cheat-key="world/god"]')).not.toBeNull();

    shell.root.querySelector<HTMLButtonElement>(".shell-window-close")?.click();
    expect(shell.isDialogOpen("cheats")).toBe(false);
  });

  it("closes cheats with Escape", () => {
    const shell = mount();
    shell.showCheats({ sections: [] });
    window.dispatchEvent(new KeyboardEvent("keydown", { code: "Escape", key: "Escape" }));
    expect(shell.isDialogOpen("cheats")).toBe(false);
    expect(shell.isPaused()).toBe(false);
  });

  it("injects the shared level block from the level provider", () => {
    const shell = mount();
    const next = vi.fn();
    shell.setLevelNavProvider(() => ({
      level: 7,
      select: vi.fn(),
      next,
      prev: vi.fn(),
    }));
    shell.showCheats({ sections: [] });

    const section = shell.root.querySelector('[data-section="level"]');
    expect(section).not.toBeNull();
    expect(section?.querySelector<HTMLInputElement>(".cheat-number-input")?.value).toBe("7");
    buttonByText(section as HTMLElement, "Next level")?.click();
    expect(next).toHaveBeenCalledOnce();
  });

  it("keeps a game-provided level section instead of duplicating it", () => {
    const shell = mount();
    shell.setLevelNavProvider(() => ({ level: 3, select: vi.fn(), next: vi.fn(), prev: vi.fn() }));
    shell.showCheats({
      sections: [
        {
          id: "level",
          label: "Campaign",
          controls: [{ kind: "action", id: "jump", label: "Jump", onSelect: vi.fn() }],
        },
      ],
    });

    expect(shell.root.querySelectorAll('[data-section="level"]')).toHaveLength(1);
    expect(shell.root.querySelector('[data-section="level"] .cheat-section-title')?.textContent).toBe(
      "Campaign",
    );
  });

  it("shows a disabled level block when the game has no levels", () => {
    const shell = mount();
    shell.setLevelNavProvider(() => null);
    shell.showCheats({ sections: [] });

    expect(shell.root.querySelector<HTMLInputElement>(".cheat-number-input")?.disabled).toBe(true);
    expect(buttonByText(shell.root, "Next level")?.disabled).toBe(true);
  });
});

describe("GameShell pause window", () => {
  it("renders the centered window with one primary action", () => {
    const shell = mount({ onRestart: vi.fn() });
    shell.setPaused(true);

    expect(shell.root.querySelector(".pause-card")).not.toBeNull();
    expect(shell.root.querySelector("#shell-pause-title")?.textContent).toBe("PAUSED");
    expect([...shell.root.querySelectorAll(".pause-button")].map((button) => button.textContent)).toEqual([
      "Resume",
      "Replay level",
      "Exit to library",
    ]);
    expect(shell.root.querySelector(".pause-button.primary")?.textContent).toBe("Resume");
    expect(shell.root.querySelector(".pause-button.primary")).toBe(document.activeElement);
  });

  it("hides save and load without a save adapter", () => {
    const shell = mount();
    shell.setPaused(true);

    expect(buttonByText(shell.root, "Save game")).toBeUndefined();
    expect(buttonByText(shell.root, "Load game")).toBeUndefined();
  });

  it("saves progress and a checkpoint into a slot", () => {
    localStorage.clear();
    const gameId = "shell-pause-save";
    localStorage.setItem(progressKey(gameId), '{"unlocked":2}');
    const shell = mount({
      save: { gameId, label: () => "Level 2", saveState: () => ({ hp: 7 }) },
    });

    shell.setPaused(true);
    buttonByText(shell.root, "Save game")?.click();
    shell.root.querySelector<HTMLButtonElement>(".pause-slot")?.click();

    expect(shell.root.querySelector(".pause-status")?.textContent).toBe("Saved to slot 1.");
    const envelope = JSON.parse(localStorage.getItem(slotKey(gameId, 1)) ?? "{}");
    expect(envelope.checkpoint).toEqual({ hp: 7 });
    expect(envelope.progress.raw).toBe('{"unlocked":2}');
    expect(envelope.label).toBe("Level 2");
    localStorage.clear();
  });

  it("restores a checkpoint without reloading", () => {
    localStorage.clear();
    const gameId = "shell-pause-load";
    localStorage.setItem(
      slotKey(gameId, 1),
      JSON.stringify({
        version: 1,
        gameId,
        slot: 1,
        savedAt: Date.now(),
        label: "Level 4",
        progress: { key: progressKey(gameId), raw: null },
        checkpoint: { hp: 9 },
      }),
    );
    const loadState = vi.fn();
    const reload = vi.fn();
    const shell = mount({ save: { gameId, loadState, reload } });

    shell.setPaused(true);
    buttonByText(shell.root, "Load game")?.click();
    shell.root.querySelector<HTMLButtonElement>(".pause-slot")?.click();
    expect(shell.root.querySelector(".pause-confirm")?.textContent).toContain("Load slot 1?");
    buttonByText(shell.root, "Load")?.click();

    expect(loadState).toHaveBeenCalledWith({ hp: 9 });
    expect(reload).not.toHaveBeenCalled();
    expect(shell.isPaused()).toBe(false);
    localStorage.clear();
  });

  it("restores progress and reloads when there is no checkpoint", () => {
    localStorage.clear();
    const gameId = "shell-pause-progress";
    localStorage.setItem(progressKey(gameId), '{"unlocked":9}');
    localStorage.setItem(
      slotKey(gameId, 1),
      JSON.stringify({
        version: 1,
        gameId,
        slot: 1,
        savedAt: Date.now(),
        label: "Old",
        progress: { key: progressKey(gameId), raw: '{"unlocked":2}' },
      }),
    );
    const reload = vi.fn();
    const shell = mount({ save: { gameId, reload } });

    shell.setPaused(true);
    buttonByText(shell.root, "Load game")?.click();
    shell.root.querySelector<HTMLButtonElement>(".pause-slot")?.click();
    buttonByText(shell.root, "Load")?.click();

    expect(localStorage.getItem(progressKey(gameId))).toBe('{"unlocked":2}');
    expect(reload).toHaveBeenCalledOnce();
    localStorage.clear();
  });

  it("walks back from the save view with Escape before resuming", () => {
    const shell = mount({ save: { gameId: "shell-pause-escape" } });
    shell.setPaused(true);
    buttonByText(shell.root, "Save game")?.click();
    expect(shell.root.querySelector(".pause-slots")).not.toBeNull();

    window.dispatchEvent(new KeyboardEvent("keydown", { code: "Escape", key: "Escape" }));
    expect(shell.root.querySelector(".pause-menu")).not.toBeNull();
    expect(shell.isPaused()).toBe(true);

    window.dispatchEvent(new KeyboardEvent("keydown", { code: "Escape", key: "Escape" }));
    expect(shell.isPaused()).toBe(false);
  });
});

describe("GameShell shared result", () => {
  it("renders the shared result window with outcome, mode and actions", () => {
    const shell = mount();
    shell.showDialog("result", {
      title: "Mission clear",
      body: "Score 671\nNext: Mission 2",
      actions: [{ label: "Next mission", variant: "primary", onClick: vi.fn() }],
    });

    expect(shell.isDialogOpen("result")).toBe(true);
    expect(shell.root.querySelector(".result-banner.win")?.textContent).toBe("Cleared");
    expect(shell.root.querySelector(".result-mode")?.textContent).toBe("Solo");
    expect(shell.root.querySelector(".shell-window-titlebar")?.textContent).toContain("RESULT");
    expect(shell.root.querySelector(".shell-window-close")).not.toBeNull();

    buttonByText(shell.root, "Next mission")?.click();
    expect(shell.isDialogOpen("result")).toBe(false);
  });

  it("marks shared rooms and closes from the red title bar button", () => {
    const shell = mount({
      room: { code: "ABC123", seat: 0, isHost: true, players: [] },
    });
    shell.showDialog("result", { title: "Game over", body: "Score 4" });

    expect(shell.root.querySelector(".result-banner.lose")).not.toBeNull();
    expect(shell.root.querySelector(".result-mode")?.textContent).toBe("Shared room");

    shell.root.querySelector<HTMLButtonElement>(".shell-window-close")?.click();
    expect(shell.isDialogOpen("result")).toBe(false);
  });

  it("adds Go Home to result dialogs when the host can exit", () => {
    const exit = vi.fn();
    const shell = mount({ onExit: exit });
    shell.showResult({ title: "Game over" });

    const home = buttonByText(shell.root, "Go Home");
    expect(home).toBeDefined();
    home?.click();
    expect(exit).toHaveBeenCalledOnce();
  });

  it("omits Go Home without an exit path", () => {
    const shell = mount();
    shell.showResult({ title: "Game over" });
    expect(buttonByText(shell.root, "Go Home")).toBeUndefined();
  });
});

describe("GameShell orientation hint", () => {
  function mockPortrait(portrait: boolean): void {
    window.matchMedia = ((query: string) => ({
      matches: portrait && query.includes("portrait"),
      media: query,
      onchange: null,
      addListener: () => undefined,
      removeListener: () => undefined,
      addEventListener: () => undefined,
      removeEventListener: () => undefined,
      dispatchEvent: () => false,
    })) as unknown as typeof window.matchMedia;
  }

  it("suggests rotating in portrait for landscape games, then dismisses", () => {
    mockPortrait(true);
    const shell = mount({ orientation: "landscape" });
    const hint = shell.root.querySelector<HTMLElement>(".shell-rotate-hint");
    expect(hint?.hidden).toBe(false);

    shell.root.querySelector<HTMLButtonElement>(".shell-rotate-close")?.click();
    expect(hint?.hidden).toBe(true);
  });

  it("stays quiet without an orientation preference", () => {
    mockPortrait(true);
    const shell = mount();
    expect(shell.root.querySelector<HTMLElement>(".shell-rotate-hint")?.hidden).toBe(true);
  });
});

describe("GameShell new game", () => {
  it("only offers New game when the game installs a reset, then confirms it", () => {
    const shell = mount();
    shell.setPaused(true);
    expect(buttonByText(shell.root, "New game")).toBeUndefined();

    const reset = vi.fn();
    shell.setNewGameHandler(reset);
    expect(buttonByText(shell.root, "New game")).toBeDefined();

    buttonByText(shell.root, "New game")?.click();
    expect(buttonByText(shell.root, "Start over")).toBeDefined();
    buttonByText(shell.root, "Start over")?.click();
    expect(reset).toHaveBeenCalledOnce();
    expect(shell.isPaused()).toBe(false);
  });

  it("hides New game in shared rooms", () => {
    const shell = mount({ room: { code: "ABC123", seat: 0, isHost: true, players: [] } });
    shell.setNewGameHandler(() => {});
    shell.setPaused(true);
    expect(buttonByText(shell.root, "New game")).toBeUndefined();
    expect(buttonByText(shell.root, "Exit to library")).toBeDefined();
  });
});

/** happy-dom has no layout, so the stick gate gets a fixed 120x120 rect. */
function stubStickBase(shell: GameShell): HTMLElement {
  const base = shell.root.querySelector<HTMLElement>(".shell-stick-base");
  const stick = shell.root.querySelector<HTMLElement>(".shell-stick");
  if (!base || !stick) throw new Error("stick not mounted");
  base.getBoundingClientRect = () =>
    ({
      x: 0,
      y: 0,
      left: 0,
      top: 0,
      right: 120,
      bottom: 120,
      width: 120,
      height: 120,
      toJSON: () => ({}),
    }) as DOMRect;
  return stick;
}

/** happy-dom has no constructor-side pointer ids or coordinates for plain Events. */
function pointerEvent(type: string, pointerId: number, x = 0, y = 0): Event {
  const event = new Event(type, { bubbles: true });
  Object.defineProperty(event, "pointerId", { value: pointerId });
  Object.defineProperty(event, "clientX", { value: x });
  Object.defineProperty(event, "clientY", { value: y });
  return event;
}

describe("GameShell main menu", () => {
  it("shows the shared menu, routes actions and hides it", () => {
    const shell = mount();
    const onAction = vi.fn();
    shell.showMainMenu(
      {
        eyebrow: "Arcade",
        title: "Test game",
        tagline: "Tagline",
        badges: ["Solo"],
        stats: [{ label: "BEST", value: "12" }],
        actions: [
          { id: "start", label: "Mulai", primary: true },
          { id: "help", label: "Cara main", keepOpen: true },
        ],
      },
      { onAction },
    );

    expect(shell.isMainMenuOpen()).toBe(true);
    const overlay = shell.root.querySelector('[data-overlay="main-menu"]');
    expect(overlay).not.toBeNull();
    expect(overlay?.textContent).toContain("Test game");
    expect(overlay?.textContent).toContain("BEST");
    expect(document.activeElement?.textContent).toContain("Mulai");

    shell.pressMainMenuAction("help");
    expect(onAction).toHaveBeenCalledWith(expect.objectContaining({ id: "help" }));

    shell.pressMainMenuPrimary();
    expect(onAction).toHaveBeenCalledWith(expect.objectContaining({ id: "start" }));

    shell.hideMainMenu();
    expect(shell.isMainMenuOpen()).toBe(false);
    expect(shell.root.querySelector('[data-overlay="main-menu"]')).toBeNull();
  });

  it("keeps pause shortcuts from firing while the menu is open", () => {
    const shell = mount();
    shell.showMainMenu(
      { actions: [{ id: "start", label: "Mulai", primary: true }] },
      { onAction: () => {} },
    );

    window.dispatchEvent(new KeyboardEvent("keydown", { code: "Escape", key: "Escape" }));
    expect(shell.isPaused()).toBe(false);
  });
});
