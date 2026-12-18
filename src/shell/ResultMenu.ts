import { icon } from "../app/components/icon";
import { h } from "../app/dom";

export type ResultStatus = "win" | "lose" | "draw" | "info";

export interface ResultAction {
  label: string;
  variant?: "primary";
  /** Default true: the dialog closes before onClick runs. */
  close?: boolean;
  onClick?: () => void;
}

export interface ResultMenuOptions {
  title: string;
  body?: string | HTMLElement;
  /** Optional structured block (stat grid, score) rendered under the title. */
  details?: HTMLElement;
  actions?: ResultAction[];
  status?: ResultStatus;
  /** "Solo", "Shared room"... shown next to the title. */
  mode?: string;
  /** Adds the shared Go Home action when the game has no Home action yet. */
  onHome?: () => void;
  onClose: () => void;
}

const STATUS_SPEC: Record<ResultStatus, { label: string; icon: string }> = {
  win: { label: "Cleared", icon: "checkCircle" },
  lose: { label: "Failed", icon: "xCircle" },
  draw: { label: "Draw", icon: "halfCircle" },
  info: { label: "Result", icon: "info" },
};

const WIN_WORDS = /\b(clear(ed)?|complete(d)?|win|won|victory|success|selesai|menang)\b/i;
const LOSE_WORDS = /\b(fail(ed)?|defeat(ed)?|game over|lose|lost|kalah|gagal)\b/i;
const DRAW_WORDS = /\b(draw|tie|seri|remis)\b/i;

function classify(text: string): ResultStatus | null {
  // Loss first: "Game over" and "Mission failed" must never read as a win.
  if (LOSE_WORDS.test(text)) return "lose";
  if (DRAW_WORDS.test(text)) return "draw";
  if (WIN_WORDS.test(text)) return "win";
  return null;
}

/** Reads the legacy title/body text and decides win, lose, draw or neutral. */
export function detectOutcome(
  title: string,
  lines: readonly string[],
  explicit?: ResultStatus,
): ResultStatus {
  if (explicit) return explicit;
  // The title is authoritative: "Mission complete" still lists "Units lost 0".
  return classify(title) ?? classify(lines.join(" ")) ?? "info";
}

export function bodyLines(body: string | HTMLElement | undefined): string[] {  if (!body) return [];
  if (typeof body === "string") {
    return body
      .split(/\n+/)
      .map((line) => line.trim())
      .filter(Boolean);
  }
  const lines: string[] = [];
  collectLines(body, lines);
  return lines;
}

function collectLines(node: Node, out: string[]): void {
  if (node.nodeType === Node.TEXT_NODE) {
    const text = node.textContent?.trim();
    if (text) out.push(text);
    return;
  }
  if (!(node instanceof HTMLElement)) return;
  if (node.matches("ul, ol")) {
    for (const item of node.querySelectorAll("li")) {
      const text = item.textContent?.trim();
      if (text) out.push(text);
    }
    return;
  }
  if (node.matches("p, li, h1, h2, h3, h4, pre, code")) {
    const text = node.textContent?.trim();
    if (text) out.push(text);
    return;
  }
  if (node.matches("button, input, select, textarea, canvas, svg, img")) return;
  for (const child of Array.from(node.childNodes)) collectLines(child, out);
}

/**
 * Shared Go Home action. It sits next to the primary action: on a loss it
 * becomes the primary (retry stays secondary), otherwise it goes just before
 * the game's primary action. Games that already ship a Home action keep it.
 */
function withHomeAction(
  actions: readonly ResultAction[],
  onHome: (() => void) | undefined,
  status: ResultStatus,
): ResultAction[] {
  const list = [...actions];
  if (!onHome) return list;
  if (list.some((action) => /^(go )?home$/i.test(action.label.trim()))) return list;

  const home: ResultAction = { label: "Go Home", onClick: onHome };
  if (list.length === 0) return [{ ...home, variant: "primary" }];

  if (status === "lose") {
    return [
      ...list.map((action) =>
        action.variant === "primary" ? { ...action, variant: undefined } : action,
      ),
      { ...home, variant: "primary" },
    ];
  }

  const primaryIndex = list.findIndex((action) => action.variant === "primary");
  const insertAt = primaryIndex >= 0 ? primaryIndex : list.length - 1;
  return [...list.slice(0, insertAt), home, ...list.slice(insertAt)];
}

/**
 * Shared end-of-level window. Games keep calling `showDialog("result", ...)`;
 * the shell normalizes that into this menu for every game.
 */
export class ResultMenu {
  readonly el: HTMLElement;

  constructor(options: ResultMenuOptions) {
    const lines = bodyLines(options.body);
    const status = detectOutcome(options.title, lines, options.status);
    const spec = STATUS_SPEC[status];
    const actions = withHomeAction(options.actions ?? [], options.onHome, status);

    this.el = h(
      "div",
      { class: `result-menu ${status}` },
      h(
        "div",
        { class: `result-banner ${status}` },
        icon(spec.icon),
        h("strong", { class: "result-banner-label", text: spec.label }),
      ),
      h(
        "div",
        { class: "result-heading" },
        h("h2", { class: "result-title", id: "shell-result-title", text: options.title }),
        options.mode ? h("span", { class: "result-mode", text: options.mode }) : null,
      ),
      options.details ?? null,
      lines.length > 0
        ? h(
            "ul",
            { class: "result-lines" },
            ...lines.map((line) => h("li", { text: line })),
          )
        : null,
      h(
        "div",
        { class: "result-actions" },
        ...(actions.length > 0
          ? actions.map((action) =>
              h(
                "button",
                {
                  class: `shell-button result-action${action.variant === "primary" ? " primary" : ""}`,
                  type: "button",
                  onclick: () => {
                    if (action.close !== false) options.onClose();
                    action.onClick?.();
                  },
                },
                action.label,
              ),
            )
          : [
              h(
                "button",
                { class: "shell-button primary result-action", type: "button", onclick: options.onClose },
                "Continue",
              ),
            ]),
      ),
    );
  }
}
