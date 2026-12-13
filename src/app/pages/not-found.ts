import { h } from "../dom";
import { navigate } from "../router";
import type { Page } from "./types";

export function createNotFoundPage(path: string): Page {
  const el = h(
    "section",
    { class: "page-view" },
    h(
      "div",
      { class: "subpage-heading" },
      h(
        "div",
        {},
        h("p", { class: "eyebrow", text: "404" }),
        h("h1", { text: "Page not found" }),
        h("p", { class: "welcome-copy", text: `No route matches ${path}.` }),
      ),
    ),
    h(
      "button",
      { class: "button button-primary", type: "button", onclick: () => navigate("/") },
      "Back to overview",
    ),
  );
  return { el, destroy: () => {} };
}
