import { h } from "../dom";
import { icon } from "./icon";

export interface DialogAction {
  label: string;
  variant?: "primary" | "danger";
  /** Default true: closes the dialog before the handler runs. */
  close?: boolean;
  onClick?: () => void;
}

export interface DialogOptions {
  title: string;
  eyebrow?: string;
  subtitle?: string;
  body?: HTMLElement | string;
  actions?: DialogAction[];
  wide?: boolean;
  /** Cannot be dismissed by backdrop click or Escape. */
  persistent?: boolean;
  onClose?: () => void;
}

export interface DialogHandle {
  el: HTMLElement;
  close(): void;
}

/**
 * Owns the legacy-style dialog layer. Dialogs are appended to <body> so they
 * sit above the app shell, and Escape closes the topmost dismissible one.
 */
export class DialogHost {
  private readonly layer: HTMLElement;
  private readonly stack: DialogHandle[] = [];

  constructor() {
    this.layer = h("div", { class: "dialog-layer" });
    document.body.append(this.layer);
    document.addEventListener("keydown", this.onKeydown);
  }

  private readonly onKeydown = (event: KeyboardEvent): void => {
    if (event.key !== "Escape") return;
    const top = [...this.stack].reverse().find((handle) => handle.el.dataset.persistent !== "true");
    if (top) {
      event.preventDefault();
      top.close();
    }
  };

  open(options: DialogOptions): DialogHandle {
    const card = h(
      "div",
      { class: `dialog${options.wide ? " dialog-wide" : ""}`, role: "dialog", "aria-modal": "true" },
      h(
        "div",
        { class: "dialog-heading" },
        h(
          "div",
          {},
          options.eyebrow ? h("p", { class: "eyebrow", text: options.eyebrow }) : null,
          h("h2", { text: options.title }),
          options.subtitle ? h("p", { class: "dialog-subtitle", text: options.subtitle }) : null,
        ),
        h(
          "button",
          {
            class: "dialog-close",
            type: "button",
            "aria-label": "Close",
            onclick: () => handle.close(),
          },
          icon("x"),
        ),
      ),
    );

    if (options.body) {
      const body = h("div", { class: "dialog-body" });
      if (typeof options.body === "string") body.textContent = options.body;
      else body.append(options.body);
      card.append(body);
    }

    if (options.actions?.length) {
      const actions = h("div", { class: "dialog-actions" });
      for (const action of options.actions) {
        actions.append(
          h(
            "button",
            {
              class: `button${action.variant === "primary" ? " button-primary" : ""}${
                action.variant === "danger" ? " button-danger" : ""
              }`,
              type: "button",
              onclick: () => {
                if (action.close !== false) handle.close();
                action.onClick?.();
              },
            },
            action.label,
          ),
        );
      }
      card.append(actions);
    }

    const backdrop = h(
      "div",
      {
        class: "dialog-backdrop",
        "data-persistent": options.persistent ? "true" : undefined,
      },
      card,
    );
    backdrop.addEventListener("click", (event) => {
      if (event.target === backdrop && !options.persistent) handle.close();
    });

    const handle: DialogHandle = {
      el: backdrop,
      close: () => {
        const position = this.stack.indexOf(handle);
        if (position === -1) return;
        this.stack.splice(position, 1);
        backdrop.remove();
        options.onClose?.();
      },
    };
    this.stack.push(handle);
    this.layer.append(backdrop);
    card.querySelector<HTMLButtonElement>(".dialog-close")?.focus();
    return handle;
  }

  destroy(): void {
    document.removeEventListener("keydown", this.onKeydown);
    for (const handle of [...this.stack].reverse()) handle.close();
    this.layer.remove();
  }
}
