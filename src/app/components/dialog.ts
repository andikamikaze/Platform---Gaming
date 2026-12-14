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

const FOCUSABLE =
  'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

let dialogSeq = 0;

/**
 * Owns the OS-style dialog layer. Dialogs are appended to <body> so they sit
 * above the desktop, trap focus, and restore it when closed.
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
    const titleId = `dialogTitle${++dialogSeq}`;
    const card = h("div", {
      class: `dialog window${options.wide ? " dialog-wide" : ""}`,
      role: "dialog",
      "aria-modal": "true",
      "aria-labelledby": titleId,
    });

    const handle: DialogHandle = {
      el: card,
      close: () => {
        const position = this.stack.indexOf(handle);
        if (position === -1) return;
        this.stack.splice(position, 1);
        backdrop.remove();
        previousFocus?.focus();
        options.onClose?.();
      },
    };

    const previousFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;

    card.append(
      h(
        "div",
        { class: "title-bar" },
        h("span", { class: "title-bar-icon" }, icon("info")),
        h("span", { class: "title-bar-text", id: titleId, text: options.title }),
        h("span", { class: "title-bar-spacer" }),
        h(
          "button",
          {
            class: "dialog-close title-bar-button",
            type: "button",
            "aria-label": "Close",
            onclick: () => handle.close(),
          },
          icon("x"),
        ),
      ),
    );

    const bodyWrap = h("div", { class: "dialog-content" });
    if (options.eyebrow) bodyWrap.append(h("p", { class: "dialog-eyebrow", text: options.eyebrow }));
    if (options.subtitle) bodyWrap.append(h("p", { class: "dialog-subtitle", text: options.subtitle }));
    if (options.body) {
      const body = h("div", { class: "dialog-body" });
      if (typeof options.body === "string") body.textContent = options.body;
      else body.append(options.body);
      bodyWrap.append(body);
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
      bodyWrap.append(actions);
    }
    card.append(bodyWrap);

    card.addEventListener("keydown", (event) => {
      if (event.key !== "Tab") return;
      const focusable = [...card.querySelectorAll<HTMLElement>(FOCUSABLE)].filter(
        (node) => node.offsetParent !== null || node === document.activeElement,
      );
      if (focusable.length === 0) return;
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

    this.stack.push(handle);
    this.layer.append(backdrop);
    card.querySelector<HTMLButtonElement>(".dialog-close")?.focus();
    return handle;
  }

  destroy(): void {
    document.removeEventListener("keydown", this.onKeydown);
    this.closeAll();
    this.layer.remove();
  }

  /** Close every open dialog, topmost first. */
  closeAll(): void {
    for (const handle of [...this.stack].reverse()) handle.close();
  }
}
