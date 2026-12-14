// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from "vitest";
import { clampWheelValue, createWheelPicker, twoDigits, WHEEL_ITEM_HEIGHT } from "./wheel-picker";
import type { WheelPickerHandle } from "./wheel-picker";

const mounted: WheelPickerHandle[] = [];

function mount(value = 5): { wheel: WheelPickerHandle; onChange: ReturnType<typeof vi.fn> } {
  const onChange = vi.fn();
  const wheel = createWheelPicker({ label: "Minutes", value, onChange });
  document.body.append(wheel.el);
  mounted.push(wheel);
  return { wheel, onChange };
}

afterEach(() => {
  for (const wheel of mounted.splice(0)) {
    wheel.destroy();
    wheel.el.remove();
  }
  vi.useRealTimers();
});

describe("wheel helpers", () => {
  it("formats values with two digits", () => {
    expect(twoDigits(0)).toBe("00");
    expect(twoDigits(5)).toBe("05");
    expect(twoDigits(99)).toBe("99");
  });

  it("clamps values into the wheel range", () => {
    expect(clampWheelValue(-4, 0, 99)).toBe(0);
    expect(clampWheelValue(120, 0, 99)).toBe(99);
    expect(clampWheelValue(4.6, 0, 99)).toBe(5);
    expect(clampWheelValue(Number.NaN, 0, 99)).toBe(0);
  });
});

describe("wheel picker", () => {
  it("renders every value and marks the selection for assistive tech", () => {
    const { wheel } = mount(5);
    expect(wheel.el.querySelectorAll(".wheel-item")).toHaveLength(100);
    expect(wheel.el.getAttribute("role")).toBe("spinbutton");
    expect(wheel.el.getAttribute("aria-valuemin")).toBe("0");
    expect(wheel.el.getAttribute("aria-valuemax")).toBe("99");
    expect(wheel.el.getAttribute("aria-valuenow")).toBe("5");
    expect(wheel.el.querySelector(".wheel-item.is-active")?.textContent).toBe("05");
  });

  it("steps with the keyboard and reports changes", () => {
    const { wheel, onChange } = mount(5);
    wheel.el.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowDown" }));
    expect(wheel.getValue()).toBe(6);
    expect(onChange).toHaveBeenLastCalledWith(6);

    wheel.el.dispatchEvent(new KeyboardEvent("keydown", { key: "PageDown" }));
    expect(wheel.getValue()).toBe(16);

    wheel.el.dispatchEvent(new KeyboardEvent("keydown", { key: "Home" }));
    expect(wheel.getValue()).toBe(0);

    wheel.el.dispatchEvent(new KeyboardEvent("keydown", { key: "End" }));
    expect(wheel.getValue()).toBe(99);
  });

  it("commits the row under the band after scrolling", () => {
    vi.useFakeTimers();
    const { wheel, onChange } = mount(5);
    const viewport = wheel.el.querySelector<HTMLElement>(".wheel-viewport")!;
    viewport.scrollTop = 12 * WHEEL_ITEM_HEIGHT;
    viewport.dispatchEvent(new Event("scroll"));
    vi.advanceTimersByTime(100);
    expect(wheel.getValue()).toBe(12);
    expect(onChange).toHaveBeenLastCalledWith(12);
    expect(wheel.el.querySelector(".wheel-item.is-active")?.textContent).toBe("12");
  });

  it("ignores duplicate scroll positions", () => {
    vi.useFakeTimers();
    const { wheel, onChange } = mount(5);
    const viewport = wheel.el.querySelector<HTMLElement>(".wheel-viewport")!;
    viewport.scrollTop = 5 * WHEEL_ITEM_HEIGHT;
    viewport.dispatchEvent(new Event("scroll"));
    vi.advanceTimersByTime(100);
    expect(onChange).not.toHaveBeenCalled();
  });

  it("slides with a mouse drag", async () => {
    const { wheel, onChange } = mount(5);
    await Promise.resolve(); // the mounted wheel centers on its value first
    const viewport = wheel.el.querySelector<HTMLElement>(".wheel-viewport")!;
    const drag = (type: string, clientY: number): void => {
      viewport.dispatchEvent(
        new PointerEvent(type, { clientY, pointerId: 1, pointerType: "mouse", button: 0, bubbles: true }),
      );
    };
    drag("pointerdown", 100);
    drag("pointermove", 100 - 3 * WHEEL_ITEM_HEIGHT);
    drag("pointerup", 100 - 3 * WHEEL_ITEM_HEIGHT);
    expect(wheel.getValue()).toBe(8);
    expect(onChange).toHaveBeenLastCalledWith(8);
  });

  it("jumps to an item when it is clicked", () => {
    const { wheel, onChange } = mount(5);
    wheel.el.querySelectorAll<HTMLElement>(".wheel-item")[42]?.click();
    expect(wheel.getValue()).toBe(42);
    expect(onChange).toHaveBeenLastCalledWith(42);
  });

  it("can update silently and ignores input while disabled", () => {
    const { wheel, onChange } = mount(5);
    wheel.setValue(7, { silent: true });
    expect(wheel.getValue()).toBe(7);
    expect(onChange).not.toHaveBeenCalled();

    wheel.setDisabled(true);
    wheel.el.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowDown" }));
    wheel.el.querySelectorAll<HTMLElement>(".wheel-item")[9]?.click();
    expect(wheel.getValue()).toBe(7);
    expect(wheel.el.getAttribute("aria-disabled")).toBe("true");
    expect(wheel.el.tabIndex).toBe(-1);
  });
});
