// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from "vitest";
import { CheatMenu, cheatCustom, cheatLevelSection, type CheatMenuOptions } from "./CheatMenu";

const menus: CheatMenu[] = [];

function menu(source: CheatMenuOptions | (() => CheatMenuOptions)): CheatMenu {
  const instance = new CheatMenu({
    provider: typeof source === "function" ? source : () => source,
  });
  menus.push(instance);
  return instance;
}

afterEach(() => {
  for (const instance of menus.splice(0)) instance.destroy();
});

function buttonByText(root: HTMLElement, text: string): HTMLButtonElement | undefined {
  return [...root.querySelectorAll<HTMLButtonElement>("button")].find(
    (button) => button.textContent?.trim() === text,
  );
}

describe("CheatMenu", () => {
  it("renders sections, rows and the note", () => {
    const instance = menu({
      note: "Local only.",
      sections: [
        {
          id: "inventory",
          label: "Inventory",
          controls: [
            { kind: "toggle", id: "items", label: "Unlimited Items", value: false, onChange: vi.fn() },
          ],
        },
        {
          id: "stats",
          label: "Stats",
          controls: [
            { kind: "number", id: "xp", label: "XP Multiplier", value: 3.5, step: 0.5, onChange: vi.fn() },
          ],
        },
      ],
    });

    expect(instance.el.querySelector(".cheat-menu-note")?.textContent).toBe("Local only.");
    expect(instance.el.querySelectorAll(".cheat-section")).toHaveLength(2);
    expect(instance.el.querySelector('[data-cheat-key="inventory/items"]')).not.toBeNull();
    expect(instance.el.querySelector('[data-cheat-key="stats/xp"] .cheat-number-input')).not.toBeNull();
  });

  it("applies toggles immediately and re-reads the provider", () => {
    let enabled = false;
    const provider = vi.fn(() => ({
      sections: [
        {
          id: "world",
          label: "World",
          controls: [
            {
              kind: "toggle" as const,
              id: "god",
              label: "God mode",
              value: enabled,
              onChange: (value: boolean) => {
                enabled = value;
              },
            },
          ],
        },
      ],
    }));
    const instance = menu(provider);

    buttonByText(instance.el, "On")?.click();
    expect(enabled).toBe(true);
    expect(provider).toHaveBeenCalledTimes(2);
    expect(buttonByText(instance.el, "On")?.getAttribute("aria-pressed")).toBe("true");
  });

  it("keeps number edits as drafts until Apply", () => {
    const changes: number[] = [];
    let value = 3;
    const instance = menu(() => ({
      sections: [
        {
          id: "stats",
          label: "Stats",
          controls: [
            {
              kind: "number",
              id: "xp",
              label: "XP",
              value,
              min: 0,
              max: 10,
              onChange: (next: number) => {
                value = next;
                changes.push(next);
              },
            },
          ],
        },
      ],
    }));

    instance.el.querySelector<HTMLButtonElement>('[aria-label="Increase XP"]')?.click();
    expect(changes).toEqual([]);
    expect(instance.el.querySelector(".cheat-menu-status")?.textContent).toBe("1 change pending");

    buttonByText(instance.el, "Apply")?.click();
    expect(changes).toEqual([4]);
    expect(instance.el.querySelector(".cheat-menu-status")?.textContent).toBe("No changes");
  });

  it("resets drafts without applying them", () => {
    const change = vi.fn();
    const instance = menu({
      sections: [
        {
          id: "stats",
          label: "Stats",
          controls: [
            { kind: "number", id: "xp", label: "XP", value: 3, onChange: change },
          ],
        },
      ],
    });

    instance.el.querySelector<HTMLButtonElement>('[aria-label="Increase XP"]')?.click();
    buttonByText(instance.el, "Reset")?.click();

    expect(change).not.toHaveBeenCalled();
    expect(instance.el.querySelector<HTMLInputElement>(".cheat-number-input")?.value).toBe("3");
  });

  it("commits a single row from its check button", () => {
    const change = vi.fn();
    const instance = menu({
      sections: [
        {
          id: "stats",
          label: "Stats",
          controls: [{ kind: "number", id: "xp", label: "XP", value: 3, onChange: change }],
        },
      ],
    });

    instance.el.querySelector<HTMLButtonElement>('[aria-label="Increase XP"]')?.click();
    instance.el.querySelector<HTMLButtonElement>('[data-cheat-commit="stats/xp"]')?.click();
    expect(change).toHaveBeenCalledWith(4);
  });

  it("runs actions and skips disabled ones", () => {
    const run = vi.fn();
    const blocked = vi.fn();
    const instance = menu({
      sections: [
        {
          id: "actions",
          label: "Actions",
          controls: [
            { kind: "action", id: "run", label: "Run", onSelect: run },
            { kind: "action", id: "blocked", label: "Blocked", disabled: true, onSelect: blocked },
          ],
        },
      ],
    });

    instance.el.querySelector<HTMLButtonElement>('[data-cheat-restore="actions/run"]')?.click();
    instance.el.querySelector<HTMLButtonElement>('[data-cheat-restore="actions/blocked"]')?.click();

    expect(run).toHaveBeenCalledOnce();
    expect(blocked).not.toHaveBeenCalled();
  });

  it("renders custom widgets and applies slider drafts", () => {
    const sliderChange = vi.fn();
    const custom = document.createElement("button");
    custom.type = "button";
    custom.textContent = "Legacy widget";
    const instance = menu({
      sections: [
        {
          id: "misc",
          label: "Misc",
          controls: [
            {
              kind: "slider",
              id: "volume",
              label: "Volume",
              value: 5,
              min: 0,
              max: 10,
              onChange: sliderChange,
            },
            cheatCustom("legacy", "Legacy", custom),
          ],
        },
      ],
    });

    expect(
      instance.el.querySelector('[data-cheat-key="misc/legacy"] .cheat-row-control button')?.textContent,
    ).toBe("Legacy widget");

    const range = instance.el.querySelector<HTMLInputElement>('input[type="range"]');
    if (range) {
      range.value = "7";
      range.dispatchEvent(new Event("input", { bubbles: true }));
    }
    buttonByText(instance.el, "Apply")?.click();
    expect(sliderChange).toHaveBeenCalledWith(7);
  });

  it("applies text and select drafts", () => {    const text = vi.fn();
    const select = vi.fn();
    const instance = menu({
      sections: [
        {
          id: "edit",
          label: "Edit",
          controls: [
            { kind: "text", id: "name", label: "Name", value: "Ace", onChange: text },
            {
              kind: "select",
              id: "speed",
              label: "Speed",
              value: "1",
              options: [
                { value: "1", label: "1x" },
                { value: "2", label: "2x" },
              ],
              onChange: select,
            },
          ],
        },
      ],
    });

    const name = instance.el.querySelector<HTMLInputElement>('[aria-label="Name"]');
    if (name) {
      name.value = "Maverick";
      name.dispatchEvent(new Event("input", { bubbles: true }));
    }
    const speed = instance.el.querySelector<HTMLSelectElement>('[aria-label="Speed"]');
    if (speed) {
      speed.value = "2";
      speed.dispatchEvent(new Event("change", { bubbles: true }));
    }

    buttonByText(instance.el, "Apply")?.click();
    expect(text).toHaveBeenCalledWith("Maverick");
    expect(select).toHaveBeenCalledWith("2");
  });

  it("renders the shared level block with picker, previous and next", () => {
    const select = vi.fn();
    const next = vi.fn();
    const prev = vi.fn();
    let level = 4;
    const instance = menu(() => ({
      sections: [
        cheatLevelSection({
          level,
          select: (value: number) => {
            level = value;
            select(value);
          },
          next: () => {
            level += 1;
            next();
          },
          prev: () => {
            level -= 1;
            prev();
          },
        }),
      ],
    }));

    const section = instance.el.querySelector('[data-section="level"]');
    expect(section?.querySelector(".cheat-section-title")?.textContent).toBe("Level");
    const input = section?.querySelector<HTMLInputElement>(".cheat-number-input");
    expect(input?.value).toBe("4");
    expect(input?.min).toBe("1");
    expect(input?.max).toBe("9999");

    if (input) {
      input.value = "42";
      input.dispatchEvent(new Event("input", { bubbles: true }));
    }
    // The row commit check applies just this control.
    section?.querySelector<HTMLButtonElement>('[data-cheat-commit="level/select"]')?.click();
    expect(select).toHaveBeenCalledWith(42);

    buttonByText(section as HTMLElement, "Next level")?.click();
    expect(next).toHaveBeenCalledOnce();
    buttonByText(section as HTMLElement, "Previous level")?.click();
    expect(prev).toHaveBeenCalledOnce();
  });

  it("disables the level block when the game has no levels", () => {
    const instance = menu({
      sections: [
        cheatLevelSection({
          level: 1,
          disabled: true,
          hint: "No levels in this game.",
          select: vi.fn(),
          next: vi.fn(),
          prev: vi.fn(),
        }),
      ],
    });

    expect(instance.el.querySelector<HTMLInputElement>(".cheat-number-input")?.disabled).toBe(true);
    expect(buttonByText(instance.el, "Next level")?.disabled).toBe(true);
    expect(buttonByText(instance.el, "Previous level")?.disabled).toBe(true);
    expect(instance.el.querySelector(".cheat-row-hint")?.textContent).toBe("No levels in this game.");
  });
});
