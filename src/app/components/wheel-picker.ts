import { h } from "../dom";

export interface WheelPickerOptions {
  /** Accessible name, e.g. "Auto-lock timeout in minutes". */
  label: string;
  value: number;
  onChange(value: number): void;
  min?: number;
  max?: number;
  /** Renders a value inside the wheel. Defaults to two digits. */
  format?(value: number): string;
  /** Spoken value for assistive tech. Defaults to the formatted value. */
  valueText?(value: number): string;
  disabled?: boolean;
  /** Rows visible at once. Odd numbers keep the selection centered. */
  visibleItems?: number;
}

export interface WheelPickerHandle {
  el: HTMLElement;
  getValue(): number;
  setValue(value: number, options?: { silent?: boolean }): void;
  setDisabled(disabled: boolean): void;
  destroy(): void;
}

export const WHEEL_ITEM_HEIGHT = 36;
/** Scroll settles for this long before the centered row is committed. */
export const WHEEL_COMMIT_DELAY = 80;

export function clampWheelValue(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return Math.min(max, Math.max(min, Math.round(value)));
}

export function twoDigits(value: number): string {
  const rounded = Math.max(0, Math.round(value));
  return rounded < 10 ? `0${rounded}` : String(rounded);
}

/**
 * Scroll-snap wheel picker: a native scroll column with a highlighted center
 * band. Native scrolling keeps trackpad, mouse wheel and touch working, while
 * the keyboard is handled explicitly for accessibility.
 */
export function createWheelPicker(options: WheelPickerOptions): WheelPickerHandle {
  const min = options.min ?? 0;
  const max = options.max ?? 99;
  const visible = Math.max(1, options.visibleItems ?? 3);
  const pad = Math.floor(visible / 2) * WHEEL_ITEM_HEIGHT;
  const format = options.format ?? twoDigits;
  const valueText = options.valueText ?? ((value: number) => format(value));
  const items: HTMLElement[] = [];
  let value = clampWheelValue(options.value, min, max);
  let disabled = options.disabled ?? false;
  let commitTimer = 0;
  let dragging = false;
  let dragStartY = 0;
  let dragStartTop = 0;
  let dragMoved = 0;
  let suppressClick = false;

  const track = h("div", { class: "wheel-track" });
  track.append(h("div", { class: "wheel-pad", "aria-hidden": "true", style: `height:${pad}px` }));
  for (let current = min; current <= max; current += 1) {
    const item = h("div", { class: "wheel-item", "data-value": String(current), text: format(current) });
    item.addEventListener("click", () => {
      if (suppressClick) {
        suppressClick = false;
        return;
      }
      if (!disabled) setValue(current);
    });
    items.push(item);
    track.append(item);
  }
  track.append(h("div", { class: "wheel-pad", "aria-hidden": "true", style: `height:${pad}px` }));

  const viewport = h("div", { class: "wheel-viewport", style: `height:${visible * WHEEL_ITEM_HEIGHT}px` }, track);
  const el = h(
    "div",
    { class: "wheel", role: "spinbutton", tabindex: 0, "aria-label": options.label },
    viewport,
    h("div", { class: "wheel-band", "aria-hidden": "true", style: `top:${pad}px` }),
  );

  const sync = (): void => {
    el.setAttribute("aria-valuemin", String(min));
    el.setAttribute("aria-valuemax", String(max));
    el.setAttribute("aria-valuenow", String(value));
    el.setAttribute("aria-valuetext", valueText(value));
    items.forEach((item, index) => item.classList.toggle("is-active", min + index === value));
  };

  const scrollToValue = (): void => {
    viewport.scrollTop = (value - min) * WHEEL_ITEM_HEIGHT;
  };

  function setValue(next: number, opts: { silent?: boolean } = {}): void {
    const clamped = clampWheelValue(next, min, max);
    const changed = clamped !== value;
    value = clamped;
    sync();
    scrollToValue();
    if (changed && !opts.silent) options.onChange(value);
  }

  const commitFromScroll = (): void => {
    const next = clampWheelValue(min + Math.round(viewport.scrollTop / WHEEL_ITEM_HEIGHT), min, max);
    if (next === value) return;
    value = next;
    sync();
    options.onChange(value);
  };

  const onScroll = (): void => {
    if (disabled || dragging) return;
    window.clearTimeout(commitTimer);
    commitTimer = window.setTimeout(commitFromScroll, WHEEL_COMMIT_DELAY);
  };

  // Mouse/pen drag: touch keeps the browser's native panning.
  const onPointerDown = (event: PointerEvent): void => {
    if (disabled || event.pointerType === "touch" || event.button !== 0) return;
    event.preventDefault();
    dragging = true;
    dragMoved = 0;
    suppressClick = false;
    dragStartY = event.clientY;
    dragStartTop = viewport.scrollTop;
    viewport.setPointerCapture?.(event.pointerId);
    el.classList.add("is-dragging");
  };

  const onPointerMove = (event: PointerEvent): void => {
    if (!dragging) return;
    const delta = event.clientY - dragStartY;
    dragMoved = Math.max(dragMoved, Math.abs(delta));
    viewport.scrollTop = dragStartTop - delta;
  };

  const endDrag = (event: PointerEvent): void => {
    if (!dragging) return;
    dragging = false;
    el.classList.remove("is-dragging");
    if (viewport.hasPointerCapture?.(event.pointerId)) viewport.releasePointerCapture?.(event.pointerId);
    suppressClick = dragMoved > 4;
    commitFromScroll();
  };

  const onKeydown = (event: KeyboardEvent): void => {
    if (disabled) return;
    const steps: Record<string, number> = {
      ArrowUp: -1,
      ArrowDown: 1,
      PageUp: -10,
      PageDown: 10,
    };
    if (event.key in steps) {
      event.preventDefault();
      setValue(value + (steps[event.key] ?? 0));
      return;
    }
    if (event.key === "Home") {
      event.preventDefault();
      setValue(min);
    } else if (event.key === "End") {
      event.preventDefault();
      setValue(max);
    }
  };

  const setDisabled = (next: boolean): void => {
    disabled = next;
    el.classList.toggle("is-disabled", disabled);
    el.setAttribute("aria-disabled", String(disabled));
    el.tabIndex = disabled ? -1 : 0;
  };

  viewport.addEventListener("scroll", onScroll, { passive: true });
  viewport.addEventListener("pointerdown", onPointerDown);
  viewport.addEventListener("pointermove", onPointerMove);
  viewport.addEventListener("pointerup", endDrag);
  viewport.addEventListener("pointercancel", endDrag);
  el.addEventListener("keydown", onKeydown);

  sync();
  setDisabled(disabled);
  // Layout only exists once the wheel is mounted; center the value then.
  queueMicrotask(scrollToValue);

  return {
    el,
    getValue: () => value,
    setValue,
    setDisabled,
    destroy: () => {
      window.clearTimeout(commitTimer);
      viewport.removeEventListener("scroll", onScroll);
      viewport.removeEventListener("pointerdown", onPointerDown);
      viewport.removeEventListener("pointermove", onPointerMove);
      viewport.removeEventListener("pointerup", endDrag);
      viewport.removeEventListener("pointercancel", endDrag);
      el.removeEventListener("keydown", onKeydown);
    },
  };
}
