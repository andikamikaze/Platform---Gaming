import { h } from "../dom";
import { icon } from "../components/icon";
import { profileStore } from "../../core/stores/profile";
import { AVATAR_COUNT, avatarSVG } from "./avatars";

export interface UnlockResult {
  name: string;
  avatar: number;
  guest: boolean;
}

export interface LockScreenOptions {
  onUnlock(result: UnlockResult): void;
}

export const UNLOCK_KEY = "gamespace.v2.unlocked";

export function isUnlocked(): boolean {
  try {
    return sessionStorage.getItem(UNLOCK_KEY) === "1";
  } catch {
    return false;
  }
}

export function setUnlocked(value: boolean): void {
  try {
    if (value) sessionStorage.setItem(UNLOCK_KEY, "1");
    else sessionStorage.removeItem(UNLOCK_KEY);
  } catch {
    /* storage may be unavailable; the lock still works for this render */
  }
}

const FOCUSABLE = 'button:not([disabled]), input:not([disabled]), [tabindex]:not([tabindex="-1"])';

/** Login gate shown over the desktop. There is no password: it selects a local profile. */
export class LockScreen {
  readonly el: HTMLElement;
  private readonly options: LockScreenOptions;
  private readonly nameInput: HTMLInputElement;
  private readonly error: HTMLElement;
  private readonly bigAvatar: HTMLElement;
  private readonly avatarButtons: HTMLButtonElement[] = [];
  private selectedAvatar: number;

  constructor(options: LockScreenOptions) {
    this.options = options;
    const profile = profileStore.getState();
    this.selectedAvatar = profile.avatar ?? 0;

    this.nameInput = h("input", {
      id: "lockName",
      type: "text",
      maxlength: 20,
      autocomplete: "off",
      value: profile.name,
      placeholder: "Player name",
    });
    this.error = h("p", { class: "lock-error", "aria-live": "polite" });
    this.bigAvatar = h("div", { class: "lock-avatar-frame" });

    const avatarStrip = h(
      "div",
      { class: "lock-avatar-strip", role: "group", "aria-label": "Choose avatar" },
      ...Array.from({ length: AVATAR_COUNT }, (_, index) => {
        const button = h(
          "button",
          {
            class: "lock-avatar-option",
            type: "button",
            "aria-label": `Avatar ${index + 1}`,
            "aria-pressed": String(index === this.selectedAvatar),
          },
          avatarSVG(index),
        );
        button.addEventListener("click", () => this.pickAvatar(index));
        this.avatarButtons.push(button);
        return button;
      }),
    );

    const login = h(
      "button",
      { class: "lock-login button button-primary", type: "button", onclick: () => this.login() },
      "Login",
    );
    const guest = h(
      "button",
      { class: "lock-guest text-action", type: "button", onclick: () => this.guest() },
      icon("user"),
      "Play as Guest",
    );

    this.el = h(
      "div",
      { class: "lock-screen" },
      h("div", { class: "lock-backdrop", "aria-hidden": "true" }),
      h(
        "div",
        {
          class: "window lock-window",
          role: "dialog",
          "aria-modal": "true",
          "aria-labelledby": "lockTitle",
        },
        h(
          "div",
          { class: "title-bar" },
          h("span", { class: "title-bar-icon" }, icon("gamepad2")),
          h("span", { class: "title-bar-text", id: "lockTitle", text: "GAME SPACE" }),
          h("span", { class: "title-bar-spacer" }),
          h("span", { class: "title-bar-grip", "aria-hidden": "true" }),
        ),
        h(
          "div",
          { class: "lock-body" },
          this.bigAvatar,
          h("h2", { class: "lock-heading", text: "Welcome Back!" }),
          h("p", { class: "lock-subtitle", text: "Sign in to continue your adventure" }),
          h("div", { class: "lock-divider", role: "presentation" }),
          avatarStrip,
          h(
            "div",
            { class: "lock-field" },
            h("span", { class: "lock-field-icon" }, icon("user")),
            h("label", { class: "sr-only", for: "lockName", text: "Player name" }),
            this.nameInput,
          ),
          this.error,
          login,
          guest,
        ),
      ),
    );

    this.nameInput.addEventListener("keydown", (event) => {
      if (event.key === "Enter") {
        event.preventDefault();
        this.login();
      }
    });

    this.el.addEventListener("keydown", (event) => {
      if (event.key !== "Tab") return;
      const focusable = [...this.el.querySelectorAll<HTMLElement>(FOCUSABLE)];
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (!first || !last) return;
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    });

    this.syncAvatar();
  }

  private pickAvatar(index: number): void {
    this.selectedAvatar = index;
    this.syncAvatar();
  }

  private syncAvatar(): void {
    this.bigAvatar.replaceChildren(avatarSVG(this.selectedAvatar, "avatar-large"));
    this.avatarButtons.forEach((button, index) =>
      button.setAttribute("aria-pressed", String(index === this.selectedAvatar)),
    );
  }

  private login(): void {
    const name = this.nameInput.value.trim();
    if (!name) {
      this.error.textContent = "Enter a name first, or play as a guest.";
      this.nameInput.focus();
      return;
    }
    profileStore.getState().setName(name);
    profileStore.getState().setAvatar(this.selectedAvatar);
    this.options.onUnlock({ name, avatar: this.selectedAvatar, guest: false });
  }

  private guest(): void {
    this.options.onUnlock({ name: "Guest", avatar: this.selectedAvatar, guest: true });
  }

  focus(): void {
    this.nameInput.focus();
    this.nameInput.select();
  }
}
