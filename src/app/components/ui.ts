import { h } from "../dom";
import { icon } from "./icon";

export function sectionHeading(eyebrow: string, title: string, hint?: string): HTMLElement {
  return h(
    "div",
    { class: "section-heading" },
    h("div", {}, h("p", { class: "eyebrow", text: eyebrow }), h("h2", { text: title })),
    hint ? h("span", { class: "section-hint", text: hint }) : null,
  );
}

export function statCard(options: {
  label: string;
  value: HTMLElement | string;
  foot: string;
  iconName: string;
}): HTMLElement {
  return h(
    "article",
    { class: "stat-card" },
    h(
      "div",
      { class: "stat-label" },
      h("span", { text: options.label }),
      h("span", { class: "stat-icon" }, icon(options.iconName)),
    ),
    typeof options.value === "string" ? h("strong", { class: "stat-value", text: options.value }) : options.value,
    h("span", { class: "stat-foot", text: options.foot }),
  );
}

export function emptyState(title: string, copy: string, action?: HTMLElement): HTMLElement {
  return h(
    "div",
    { class: "empty-state" },
    h("strong", { text: title }),
    h("p", { text: copy }),
    action ?? null,
  );
}

export function pageHeading(eyebrow: string, title: string, copy: string): HTMLElement {
  return h(
    "div",
    { class: "subpage-heading" },
    h(
      "div",
      {},
      h("p", { class: "eyebrow", text: eyebrow }),
      h("h1", { text: title }),
      h("p", { class: "welcome-copy", text: copy }),
    ),
  );
}
