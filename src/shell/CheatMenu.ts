import { icon } from "../app/components/icon";
import { h } from "../app/dom";

interface CheatControlBase {
  id: string;
  label: string;
  hint?: string;
  /** Pixel icon name; defaults per control kind. */
  icon?: string;
  disabled?: boolean;
}

export interface CheatToggle extends CheatControlBase {
  kind: "toggle";
  value: boolean;
  onChange: (value: boolean) => void;
}

export interface CheatNumber extends CheatControlBase {
  kind: "number";
  value: number;
  min?: number;
  max?: number;
  step?: number;
  suffix?: string;
  onChange: (value: number) => void;
}

export interface CheatSlider extends CheatControlBase {
  kind: "slider";
  value: number;
  min: number;
  max: number;
  step?: number;
  format?: (value: number) => string;
  onChange: (value: number) => void;
}

export interface CheatText extends CheatControlBase {
  kind: "text";
  value: string;
  placeholder?: string;
  maxLength?: number;
  onChange: (value: string) => void;
}

export interface CheatSelect extends CheatControlBase {
  kind: "select";
  value: string;
  options: Array<{ value: string; label: string }>;
  onChange: (value: string) => void;
}

export interface CheatAction extends CheatControlBase {
  kind: "action";
  variant?: "primary" | "danger";
  onSelect: () => void;
}

/** Escape hatch for bespoke legacy widgets (level pickers, colour swatches...). */
export interface CheatCustom extends CheatControlBase {
  kind: "custom";
  el: HTMLElement;
}

export type CheatControl =
  | CheatToggle
  | CheatNumber
  | CheatSlider
  | CheatText
  | CheatSelect
  | CheatAction
  | CheatCustom;

export interface CheatSection {
  id: string;
  label: string;
  controls: CheatControl[];
}

export interface CheatMenuOptions {
  note?: string;
  sections: CheatSection[];
}

export interface CheatMenuConfig {
  /** Called on open, after every change and when applying drafts. */
  provider: () => CheatMenuOptions;
}

/**
 * Level navigation a game exposes to the shared cheat menu. The shell renders
 * the standard Level block (number picker, previous, next) from this.
 */
export interface CheatLevelNav {
  /** Current level, 1-based. */
  level: number;
  /** Lowest level; defaults to 1. */
  min?: number;
  /** Highest level the picker accepts; defaults to 9999 (campaign + endless). */
  max?: number;
  /** Extra line under the Level row (e.g. campaign length or locked reason). */
  hint?: string;
  /** True when the game has no level concept (or cheats are off in this mode). */
  disabled?: boolean;
  select: (level: number) => void;
  next: () => void;
  prev: () => void;
}

/** Standard Level section shared by every game's cheat menu. */
export function cheatLevelSection(nav: CheatLevelNav): CheatSection {
  const min = nav.min ?? 1;
  const max = nav.max ?? 9999;
  const disabled = nav.disabled ?? false;
  return cheatSection("level", "Level", [
    cheatNumber("select", "Level", nav.level, nav.select, {
      min,
      max,
      disabled,
      hint: nav.hint,
    }),
    cheatAction("prev", "Previous level", nav.prev, {
      disabled: disabled || nav.level <= min,
    }),
    cheatAction("next", "Next level", nav.next, { disabled }),
  ]);
}

const DEFAULT_ICON: Record<CheatControl["kind"], string> = {
  toggle: "lightning",
  number: "sliders",
  slider: "sliders",
  text: "pencil",
  select: "list",
  action: "play",
  custom: "wrench",
};

/* ------------------------------- builders -------------------------------- */

export function cheatToggle(
  id: string,
  label: string,
  value: boolean,
  onChange: (value: boolean) => void,
  extra: Partial<Omit<CheatToggle, "kind" | "id" | "label" | "value" | "onChange">> = {},
): CheatToggle {
  return { kind: "toggle", id, label, value, onChange, ...extra };
}

export function cheatAction(
  id: string,
  label: string,
  onSelect: () => void,
  extra: Partial<Omit<CheatAction, "kind" | "id" | "label" | "onSelect">> = {},
): CheatAction {
  return { kind: "action", id, label, onSelect, ...extra };
}

export function cheatNumber(
  id: string,
  label: string,
  value: number,
  onChange: (value: number) => void,
  extra: Partial<Omit<CheatNumber, "kind" | "id" | "label" | "value" | "onChange">> = {},
): CheatNumber {
  return { kind: "number", id, label, value, onChange, ...extra };
}

export function cheatText(
  id: string,
  label: string,
  value: string,
  onChange: (value: string) => void,
  extra: Partial<Omit<CheatText, "kind" | "id" | "label" | "value" | "onChange">> = {},
): CheatText {
  return { kind: "text", id, label, value, onChange, ...extra };
}

export function cheatCustom(
  id: string,
  label: string,
  el: HTMLElement,
  extra: Partial<Omit<CheatCustom, "kind" | "id" | "label" | "el">> = {},
): CheatCustom {
  return { kind: "custom", id, label, el, ...extra };
}

export function cheatSection(id: string, label: string, controls: CheatControl[]): CheatSection {
  return { id, label, controls };
}

function controlKey(sectionId: string, controlId: string): string {
  return `${sectionId}/${controlId}`;
}

function draftText(control: CheatControl, value: string): string {
  if (control.kind === "number" || control.kind === "slider") {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? value : "0";
  }
  return value;
}

function initialText(control: CheatControl): string {
  if (control.kind === "number" || control.kind === "slider") return String(control.value);
  if (control.kind === "text" || control.kind === "select") return control.value;
  return "";
}

/**
 * Compact mod-menu style cheat panel shared by every game. Games provide
 * sections of controls; this component handles the rows, drafts and Apply.
 */
export class CheatMenu {
  readonly el: HTMLElement;

  private readonly provider: () => CheatMenuOptions;
  private readonly body: HTMLElement;
  private readonly status: HTMLElement;
  private readonly applyButton: HTMLButtonElement;
  private readonly resetButton: HTMLButtonElement;
  private readonly drafts = new Map<string, string>();
  private options: CheatMenuOptions = { sections: [] };
  private pendingFocus: string | null = null;
  private destroyed = false;

  constructor(config: CheatMenuConfig) {
    this.provider = config.provider;
    this.body = h("div", { class: "cheat-menu-body" });
    this.status = h("span", { class: "cheat-menu-status", "aria-live": "polite" });
    this.resetButton = h(
      "button",
      { class: "shell-button", type: "button", onclick: () => this.resetAll() },
      "Reset",
    );
    this.applyButton = h(
      "button",
      { class: "shell-button primary", type: "button", onclick: () => this.applyAll() },
      "Apply",
    );
    this.el = h(
      "div",
      { class: "cheat-menu" },
      this.body,
      h("footer", { class: "cheat-menu-footer" }, this.status, this.resetButton, this.applyButton),
    );
    this.refresh();
  }

  destroy(): void {
    this.destroyed = true;
  }

  /** Re-reads the provider and re-renders, keeping pending drafts. */
  refresh(): void {
    if (this.destroyed) return;
    const active =
      document.activeElement instanceof HTMLElement
        ? document.activeElement.closest<HTMLElement>("[data-cheat-key]")
        : null;
    if (active?.dataset.cheatKey) this.pendingFocus = active.dataset.cheatKey;

    this.options = this.provider();
    const live = new Set(
      this.options.sections.flatMap((section) =>
        section.controls.map((control) => controlKey(section.id, control.id)),
      ),
    );
    for (const key of [...this.drafts.keys()]) if (!live.has(key)) this.drafts.delete(key);
    // Drop drafts that match the freshly provided value again.
    for (const section of this.options.sections) {
      for (const control of section.controls) {
        const key = controlKey(section.id, control.id);
        if (this.drafts.get(key) === initialText(control)) this.drafts.delete(key);
      }
    }

    this.render();
    if (this.pendingFocus) {
      this.el
        .querySelector<HTMLElement>(`[data-cheat-restore="${this.pendingFocus}"]`)
        ?.focus();
      this.pendingFocus = null;
    }
  }

  private render(): void {
    const sections = this.options.sections.filter((section) => section.controls.length > 0);
    const nodes: HTMLElement[] = [];
    if (this.options.note) {
      nodes.push(h("p", { class: "cheat-menu-note", text: this.options.note }));
    }
    if (sections.length === 0) {
      nodes.push(h("p", { class: "cheat-menu-empty", text: "No cheats available." }));
    } else {
      for (const section of sections) nodes.push(this.renderSection(section));
    }
    this.body.replaceChildren(...nodes);
    this.updateFooter();
  }

  private renderSection(section: CheatSection): HTMLElement {
    return h(
      "section",
      { class: "cheat-section", "data-section": section.id },
      h("h3", { class: "cheat-section-title", text: section.label }),
      ...section.controls.map((control) => this.renderRow(section, control)),
    );
  }

  private renderRow(section: CheatSection, control: CheatControl): HTMLElement {
    const key = controlKey(section.id, control.id);
    return h(
      "div",
      {
        class: `cheat-row${control.disabled ? " disabled" : ""}`,
        "data-cheat-key": key,
        "data-kind": control.kind,
      },
      h(
        "span",
        { class: "cheat-row-icon", "aria-hidden": "true" },
        icon(control.icon ?? DEFAULT_ICON[control.kind]),
      ),
      h(
        "span",
        { class: "cheat-row-label" },
        h("span", { class: "cheat-row-name", text: control.label }),
        control.hint ? h("small", { class: "cheat-row-hint", text: control.hint }) : null,
      ),
      h("div", { class: "cheat-row-control" }, this.renderControl(control, key)),
    );
  }

  private renderControl(control: CheatControl, key: string): HTMLElement {
    switch (control.kind) {
      case "toggle": {
        const group = h("div", {
          class: "cheat-toggle",
          role: "group",
          "aria-label": control.label,
        });
        for (const value of [false, true]) {
          group.append(
            h(
              "button",
              {
                class: "cheat-toggle-option",
                type: "button",
                "aria-pressed": String(control.value === value),
                "data-cheat-restore": control.value === value ? key : null,
                disabled: control.disabled,
                onclick: () => {
                  if (control.disabled || control.value === value) return;
                  control.onChange(value);
                  this.refresh();
                },
              },
              value ? "On" : "Off",
            ),
          );
        }
        return group;
      }
      case "number":
        return this.renderNumber(control, key);
      case "slider":
        return this.renderSlider(control, key);
      case "text":
        return this.renderText(control, key);
      case "select":
        return this.renderSelect(control, key);
      case "action":
        return h(
          "button",
          {
            class: `shell-button cheat-action${control.variant ? ` ${control.variant}` : ""}`,
            type: "button",
            disabled: control.disabled,
            "data-cheat-restore": key,
            onclick: () => {
              control.onSelect();
              this.refresh();
            },
          },
          control.label,
        );
      case "custom":
        return control.el;
    }
  }

  private renderNumber(control: CheatNumber, key: string): HTMLElement {
    const step = control.step ?? 1;
    const input = h("input", {
      class: "cheat-input cheat-number-input",
      type: "number",
      value: this.drafts.get(key) ?? String(control.value),
      min: control.min,
      max: control.max,
      step,
      "aria-label": control.label,
      disabled: control.disabled,
      oninput: (event: Event) => this.setDraft(key, (event.target as HTMLInputElement).value),
    });
    const nudge = (direction: number): void => {
      const raw = Number(this.drafts.get(key) ?? control.value);
      const next = Math.min(
        control.max ?? Number.POSITIVE_INFINITY,
        Math.max(control.min ?? Number.NEGATIVE_INFINITY, (Number.isFinite(raw) ? raw : 0) + direction * step),
      );
      input.value = String(next);
      this.setDraft(key, String(next));
    };
    return h(
      "div",
      { class: "cheat-number" },
      h(
        "button",
        {
          class: "cheat-step",
          type: "button",
          "aria-label": `Decrease ${control.label}`,
          disabled: control.disabled,
          onclick: () => nudge(-1),
        },
        icon("minus"),
      ),
      input,
      control.suffix ? h("span", { class: "cheat-suffix", text: control.suffix }) : null,
      h(
        "button",
        {
          class: "cheat-step",
          type: "button",
          "aria-label": `Increase ${control.label}`,
          disabled: control.disabled,
          onclick: () => nudge(1),
        },
        icon("plus"),
      ),
      this.commitButton(key, control),
    );
  }

  private renderSlider(control: CheatSlider, key: string): HTMLElement {
    const output = h("output", {
      class: "cheat-range-value",
      text: control.format?.(control.value) ?? String(control.value),
    });
    const input = h("input", {
      class: "cheat-range",
      type: "range",
      value: this.drafts.get(key) ?? String(control.value),
      min: control.min,
      max: control.max,
      step: control.step ?? 1,
      "aria-label": control.label,
      disabled: control.disabled,
      oninput: (event: Event) => {
        const value = (event.target as HTMLInputElement).value;
        output.textContent = control.format?.(Number(value)) ?? value;
        this.setDraft(key, value);
      },
    });
    return h("div", { class: "cheat-slider" }, input, output, this.commitButton(key, control));
  }

  private renderText(control: CheatText, key: string): HTMLElement {
    const input = h("input", {
      class: "cheat-input",
      type: "text",
      value: this.drafts.get(key) ?? control.value,
      placeholder: control.placeholder,
      maxlength: control.maxLength,
      "aria-label": control.label,
      disabled: control.disabled,
      oninput: (event: Event) => this.setDraft(key, (event.target as HTMLInputElement).value),
    });
    return h("div", { class: "cheat-text" }, input, this.commitButton(key, control));
  }

  private renderSelect(control: CheatSelect, key: string): HTMLElement {
    const select = h(
      "select",
      {
        class: "cheat-select",
        "aria-label": control.label,
        disabled: control.disabled,
        onchange: (event: Event) => this.setDraft(key, (event.target as HTMLSelectElement).value),
      },
      ...control.options.map((option) =>
        h(
          "option",
          { value: option.value, selected: option.value === (this.drafts.get(key) ?? control.value) },
          option.label,
        ),
      ),
    );
    return h("div", { class: "cheat-select-wrap" }, select, this.commitButton(key, control));
  }

  private commitButton(key: string, control: CheatControl): HTMLButtonElement {
    return h(
      "button",
      {
        class: "cheat-commit",
        type: "button",
        "aria-label": `Apply ${control.label}`,
        "data-cheat-commit": key,
        disabled: control.disabled || !this.drafts.has(key),
        onclick: () => this.commit(key),
      },
      icon("check"),
    );
  }

  private setDraft(key: string, value: string): void {
    const resolved = this.resolve(key);
    if (!resolved) return;
    const normalized = draftText(resolved.control, value);
    if (normalized === initialText(resolved.control)) this.drafts.delete(key);
    else this.drafts.set(key, normalized);

    const commit = this.el.querySelector<HTMLButtonElement>(`[data-cheat-commit="${key}"]`);
    if (commit) commit.disabled = !this.drafts.has(key);
    this.updateFooter();
  }

  private commit(key: string): void {
    const resolved = this.resolve(key);
    const raw = this.drafts.get(key);
    if (!resolved || raw === undefined) return;
    this.drafts.delete(key);
    this.applyValue(resolved.control, raw);
    this.refresh();
  }

  private applyAll(): void {
    const entries = [...this.drafts.entries()];
    this.drafts.clear();
    for (const [key, raw] of entries) {
      const resolved = this.resolve(key);
      if (resolved) this.applyValue(resolved.control, raw);
    }
    this.refresh();
  }

  private resetAll(): void {
    this.drafts.clear();
    this.refresh();
  }

  private applyValue(control: CheatControl, raw: string): void {
    switch (control.kind) {
      case "number":
      case "slider":
        control.onChange(Number(raw));
        break;
      case "text":
      case "select":
        control.onChange(raw);
        break;
      default:
        break;
    }
  }

  private resolve(key: string): { section: CheatSection; control: CheatControl } | null {
    const [sectionId, controlId] = key.split("/");
    for (const section of this.options.sections) {
      if (section.id !== sectionId) continue;
      const control = section.controls.find((entry) => entry.id === controlId);
      if (control) return { section, control };
    }
    return null;
  }

  private updateFooter(): void {
    const count = this.drafts.size;
    this.status.textContent = count === 0 ? "No changes" : `${count} change${count === 1 ? "" : "s"} pending`;
    this.applyButton.disabled = count === 0;
    this.resetButton.disabled = count === 0;
  }
}
