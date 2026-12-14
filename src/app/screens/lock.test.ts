// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { LockScreen } from "./lock";
import { profileStore } from "../../core/stores/profile";

const mounted: LockScreen[] = [];

function mount(onUnlock = vi.fn()): { screen: LockScreen; onUnlock: ReturnType<typeof vi.fn> } {
  const screen = new LockScreen({ onUnlock });
  document.body.append(screen.el);
  mounted.push(screen);
  return { screen, onUnlock };
}

beforeEach(() => {
  profileStore.setState({ name: "", avatar: 0 });
});

afterEach(() => {
  for (const screen of mounted.splice(0)) screen.el.remove();
});

describe("lock screen", () => {
  it("requires a name before login", () => {
    const { screen, onUnlock } = mount();
    screen.el.querySelector<HTMLButtonElement>(".lock-login")?.click();
    expect(onUnlock).not.toHaveBeenCalled();
    expect(screen.el.querySelector(".lock-error")?.textContent).toContain("Enter a name");
  });

  it("saves the name and chosen avatar on login", () => {
    const { screen, onUnlock } = mount();
    screen.el.querySelector<HTMLInputElement>("#lockName")!.value = "Ada";
    screen.el.querySelectorAll<HTMLButtonElement>(".lock-avatar-option")[2]?.click();
    screen.el.querySelector<HTMLButtonElement>(".lock-login")?.click();

    expect(onUnlock).toHaveBeenCalledWith({ name: "Ada", avatar: 2, guest: false });
    expect(profileStore.getState().name).toBe("Ada");
    expect(profileStore.getState().avatar).toBe(2);
  });

  it("lets a guest in without overwriting the saved profile", () => {
    profileStore.setState({ name: "Saved", avatar: 4 });
    const { screen, onUnlock } = mount();
    screen.el.querySelector<HTMLButtonElement>(".lock-guest")?.click();

    expect(onUnlock).toHaveBeenCalledWith({ name: "Guest", avatar: 4, guest: true });
    expect(profileStore.getState().name).toBe("Saved");
    expect(profileStore.getState().avatar).toBe(4);
  });

  it("marks the selected avatar for assistive tech", () => {
    const { screen } = mount();
    const options = [...screen.el.querySelectorAll<HTMLButtonElement>(".lock-avatar-option")];
    options[5]?.click();
    expect(options[5]?.getAttribute("aria-pressed")).toBe("true");
    expect(options[0]?.getAttribute("aria-pressed")).toBe("false");
  });

  it("has no password field", () => {
    const { screen } = mount();
    expect(screen.el.querySelector('input[type="password"]')).toBeNull();
  });
});
