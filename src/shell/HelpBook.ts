import { h } from "../app/dom";

/** One newspaper page worth of help content. */
export interface HelpSection {
  title: string;
  /** Simple bullet list. */
  items?: string[];
  /** Rich content kept as-is (legacy help bodies, tables, buttons...). */
  body?: HTMLElement | string;
}

export interface HelpBookOptions {
  gameTitle: string;
  sections: HelpSection[];
  /** Masthead line under the game title. Defaults to "HOW TO PLAY". */
  subtitle?: string;
  /** Called by the last page's "Got it" button. */
  onDone: () => void;
}

const SPREAD_QUERY = "(min-width: 720px)";

/**
 * Shared newspaper-style help reader. Owns the masthead, the two-page spread,
 * pagination and the Previous/Next controls. Games only provide sections.
 */
export class HelpBook {
  readonly el: HTMLElement;

  private readonly options: HelpBookOptions;
  private readonly sections: HelpSection[];
  private readonly perSpread: number;
  private spreadIndex = 0;
  private readonly spreadEl: HTMLElement;
  private readonly metaEl: HTMLElement;
  private readonly indicatorEl: HTMLElement;
  private readonly prevButton: HTMLButtonElement;
  private readonly nextButton: HTMLButtonElement;

  private readonly keyHandler = (event: KeyboardEvent): void => {
    if (event.defaultPrevented || event.ctrlKey || event.metaKey || event.altKey) return;
    const target = event.target instanceof HTMLElement ? event.target : null;
    if (target?.closest("input, textarea, select, [contenteditable]")) return;
    if (event.key === "ArrowLeft" || event.key === "PageUp") {
      event.preventDefault();
      this.go(-1);
    } else if (event.key === "ArrowRight" || event.key === "PageDown") {
      event.preventDefault();
      this.go(1);
    }
  };

  constructor(options: HelpBookOptions) {
    this.options = options;
    this.sections =
      options.sections.length > 0 ? options.sections : [{ title: "How to play", body: "No help available." }];
    this.perSpread =
      typeof window.matchMedia === "function" && window.matchMedia(SPREAD_QUERY).matches ? 2 : 1;

    this.spreadEl = h("div", { class: "help-spread" });
    this.metaEl = h("div", { class: "help-masthead-meta" });
    this.indicatorEl = h("span", { class: "help-page-indicator", "aria-live": "polite" });
    this.prevButton = h(
      "button",
      { class: "shell-button help-nav", type: "button", "data-nav": "prev", onclick: () => this.go(-1) },
      "Previous",
    );
    this.nextButton = h(
      "button",
      { class: "shell-button primary help-nav", type: "button", "data-nav": "next", onclick: () => this.go(1) },
    );

    this.el = h(
      "div",
      { class: "help-book" },
      h(
        "header",
        { class: "help-masthead" },
        h("p", { class: "help-kicker", text: "GAME SPACE - PLAYER MANUAL" }),
        h("h2", { class: "help-masthead-title", id: "shell-help-title", text: options.gameTitle }),
        h("p", { class: "help-masthead-sub", text: options.subtitle ?? "HOW TO PLAY" }),
        this.metaEl,
      ),
      this.spreadEl,
      h("footer", { class: "help-footer" }, this.prevButton, this.indicatorEl, this.nextButton),
    );

    window.addEventListener("keydown", this.keyHandler);
    this.render();
  }

  destroy(): void {
    window.removeEventListener("keydown", this.keyHandler);
  }

  private spreadCount(): number {
    return Math.max(1, Math.ceil(this.sections.length / this.perSpread));
  }

  private go(delta: number): void {
    if (delta > 0 && this.spreadIndex >= this.spreadCount() - 1) {
      this.options.onDone();
      return;
    }
    const next = Math.min(Math.max(this.spreadIndex + delta, 0), this.spreadCount() - 1);
    if (next === this.spreadIndex) return;
    this.spreadIndex = next;
    this.render();
  }

  private render(): void {
    const start = this.spreadIndex * this.perSpread;
    const end = Math.min(start + this.perSpread, this.sections.length);
    const pages: HTMLElement[] = [];
    for (let index = start; index < end; index += 1) {
      pages.push(this.page(this.sections[index]!, index));
    }
    if (pages.length === 1 && this.perSpread === 2) pages[0]!.classList.add("full");
    this.spreadEl.replaceChildren(...pages);

    const range = end - start > 1 ? `${start + 1}-${end}` : `${start + 1}`;
    this.indicatorEl.textContent = `${range} / ${this.sections.length}`;
    this.metaEl.replaceChildren(
      h("span", { text: `LEMBAR ${this.spreadIndex + 1} / ${this.spreadCount()}` }),
      h("span", { text: `${range} DARI ${this.sections.length}` }),
    );
    this.prevButton.disabled = this.spreadIndex === 0;
    const last = this.spreadIndex >= this.spreadCount() - 1;
    this.nextButton.textContent = last ? "Got it" : "Next";
  }

  private page(section: HelpSection, index: number): HTMLElement {
    const body = h("div", { class: "help-page-body" });
    if (section.items?.length) {
      body.append(
        h(
          "ul",
          { class: "help-list" },
          ...section.items.map((item) => h("li", { text: item })),
        ),
      );
    }
    if (typeof section.body === "string") body.append(h("p", { text: section.body }));
    else if (section.body) body.append(section.body);

    return h(
      "article",
      { class: "help-page", "data-page": String(index + 1) },
      h("h3", { class: "help-headline", text: section.title }),
      body,
      h("span", { class: "help-page-number", text: String(index + 1) }),
    );
  }
}

/**
 * Turns a legacy help body (usually `h3` + `ul` blocks) into sections without
 * touching the game's markup. Wrappers are walked, lists are preserved and
 * anything before the first heading becomes an "Overview" section.
 */
export function normalizeHelpSections(source: HTMLElement | string | null | undefined): HelpSection[] {
  if (!source) return [];
  if (typeof source === "string") return [{ title: "How to play", body: source }];

  const sections: HelpSection[] = [];
  let title = "";
  let content: Node[] = [];

  const flush = (): void => {
    if (content.length === 0) {
      title = "";
      return;
    }
    sections.push({
      title: title || "Overview",
      body: h("div", { class: "help-legacy-body" }, ...content),
    });
    title = "";
    content = [];
  };

  const walk = (node: Node): void => {
    for (const child of Array.from(node.childNodes)) {
      if (child.nodeType === Node.TEXT_NODE) {
        if (child.textContent?.trim()) content.push(child.cloneNode());
        continue;
      }
      if (child.nodeType !== Node.ELEMENT_NODE) continue;
      const element = child as HTMLElement;
      if (/^H[23]$/i.test(element.tagName)) {
        flush();
        title = element.textContent?.trim() || "Section";
        continue;
      }
      const isLeaf = /^(UL|OL|TABLE|PRE|CODE)$/.test(element.tagName);
      if (!isLeaf && element.querySelector("h2, h3")) {
        walk(element);
        continue;
      }
      content.push(element.cloneNode(true));
    }
  };

  walk(source);
  flush();

  if (sections.length === 0) {
    return [{ title: "How to play", body: source.cloneNode(true) as HTMLElement }];
  }
  return sections;
}
