// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { h } from "../app/dom";
import { HelpBook, normalizeHelpSections, type HelpSection } from "./HelpBook";

const originalMatchMedia = window.matchMedia;
const books: HelpBook[] = [];

beforeEach(() => {
  stubMatchMedia(true);
});

afterEach(() => {
  for (const book of books.splice(0)) book.destroy();
  window.matchMedia = originalMatchMedia;
});

function stubMatchMedia(matches: boolean): void {
  window.matchMedia = ((query: string) => ({
    matches,
    media: query,
    onchange: null,
    addListener: () => undefined,
    removeListener: () => undefined,
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
    dispatchEvent: () => false,
  })) as unknown as typeof window.matchMedia;
}

function book(sections: HelpSection[], onDone = vi.fn()): HelpBook {
  const instance = new HelpBook({ gameTitle: "Test game", sections, onDone });
  books.push(instance);
  return instance;
}

function bodyText(section: HelpSection | undefined): string {
  const body = section?.body;
  if (!body) return "";
  return typeof body === "string" ? body : (body.textContent ?? "");
}

const five: HelpSection[] = Array.from({ length: 5 }, (_, index) => ({
  title: `Section ${index + 1}`,
  items: [`Item ${index + 1}`],
}));

describe("normalizeHelpSections", () => {
  it("splits legacy h3 + ul bodies and keeps intro content", () => {
    const body = h(
      "div",
      {},
      h("p", { text: "Intro" }),
      h("h3", { text: "Desktop" }),
      h("ul", {}, h("li", { text: "WASD" }), h("li", { text: "Space" })),
      h("h3", { text: "Rules" }),
      h("p", { text: "Rule text" }),
    );

    const sections = normalizeHelpSections(body);
    expect(sections.map((section) => section.title)).toEqual(["Overview", "Desktop", "Rules"]);
    expect(bodyText(sections[1])).toContain("WASD");
    expect(bodyText(sections[2])).toContain("Rule text");
  });

  it("walks nested wrappers instead of treating them as one block", () => {
    const body = h(
      "div",
      {},
      h(
        "section",
        {},
        h("h3", { text: "Mobile" }),
        h("ul", {}, h("li", { text: "D-pad to fly" })),
      ),
    );

    const sections = normalizeHelpSections(body);
    expect(sections).toHaveLength(1);
    expect(sections[0]?.title).toBe("Mobile");
    expect(bodyText(sections[0])).toContain("D-pad to fly");
  });

  it("turns a plain string into one section", () => {
    expect(normalizeHelpSections("Just text")).toEqual([{ title: "How to play", body: "Just text" }]);
  });
});

describe("HelpBook", () => {
  it("shows two sections per spread and paginates", () => {
    const done = vi.fn();
    const help = book(five, done);

    expect(help.el.querySelectorAll(".help-page")).toHaveLength(2);
    expect(help.el.querySelector(".help-page-indicator")?.textContent).toBe("1-2 / 5");
    expect(help.el.querySelector(".help-masthead-meta")?.textContent).toContain("LEMBAR 1 / 3");

    const prev = help.el.querySelector<HTMLButtonElement>('[data-nav="prev"]');
    const next = help.el.querySelector<HTMLButtonElement>('[data-nav="next"]');
    expect(prev?.disabled).toBe(true);
    expect(next?.textContent).toBe("Next");

    next?.click();
    expect(help.el.querySelector(".help-page-indicator")?.textContent).toBe("3-4 / 5");
    expect(prev?.disabled).toBe(false);

    next?.click();
    expect(help.el.querySelector(".help-page-indicator")?.textContent).toBe("5 / 5");
    expect(help.el.querySelector(".help-page.full")).not.toBeNull();
    expect(next?.textContent).toBe("Got it");

    next?.click();
    expect(done).toHaveBeenCalledOnce();
  });

  it("falls back to one page per spread on small screens", () => {
    stubMatchMedia(false);
    const help = book(five);
    const next = help.el.querySelector<HTMLButtonElement>('[data-nav="next"]');

    expect(help.el.querySelectorAll(".help-page")).toHaveLength(1);
    expect(help.el.querySelector(".help-page-indicator")?.textContent).toBe("1 / 5");

    next?.click();
    expect(help.el.querySelector(".help-page-indicator")?.textContent).toBe("2 / 5");
  });

  it("navigates with the keyboard and stops after destroy", () => {
    const help = book(five);
    window.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowRight" }));
    expect(help.el.querySelector(".help-page-indicator")?.textContent).toBe("3-4 / 5");

    window.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowLeft" }));
    expect(help.el.querySelector(".help-page-indicator")?.textContent).toBe("1-2 / 5");

    help.destroy();
    window.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowRight" }));
    expect(help.el.querySelector(".help-page-indicator")?.textContent).toBe("1-2 / 5");
  });
});
