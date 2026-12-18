// @vitest-environment happy-dom
import { describe, expect, it, vi } from "vitest";
import { h } from "../app/dom";
import { ResultMenu, bodyLines, detectOutcome } from "./ResultMenu";

describe("result outcome detection", () => {
  it("reads wins, losses and draws from legacy titles", () => {
    expect(detectOutcome("Mission clear", [])).toBe("win");
    expect(detectOutcome("Campaign complete!", [])).toBe("win");
    expect(detectOutcome("Game over", [])).toBe("lose");
    expect(detectOutcome("Mission failed", ["Score 10"])).toBe("lose");
    expect(detectOutcome("Seri", [])).toBe("draw");
    expect(detectOutcome("Summary", [])).toBe("info");
  });

  it("never reports a loss as a win", () => {
    expect(detectOutcome("Result", ["You lost the mission"])).toBe("lose");
    expect(detectOutcome("Result", ["Victory was close, but you failed"])).toBe("lose");
  });

  it("trusts the title over a stat line", () => {
    expect(detectOutcome("Mission complete", ["Units lost 0 - Buildings lost 0"])).toBe("win");
  });

  it("honours an explicit outcome", () => {
    expect(detectOutcome("Game over", [], "win")).toBe("win");
  });
});

describe("result body lines", () => {
  it("splits strings and nested paragraphs", () => {
    expect(bodyLines("First line\n\nSecond line")).toEqual(["First line", "Second line"]);
    const body = h(
      "div",
      {},
      h("p", { text: "Score 10" }),
      h("div", {}, h("p", { text: "Next: Mission 2" })),
      h("ul", {}, h("li", { text: "Kills 3" })),
      h("button", { type: "button" }, "Ignored"),
    );
    expect(bodyLines(body)).toEqual(["Score 10", "Next: Mission 2", "Kills 3"]);
  });
});

describe("ResultMenu", () => {
  it("renders a clear banner, title, mode, lines and actions", () => {
    const menu = new ResultMenu({
      title: "Mission clear",
      body: h("div", {}, h("p", { text: "Score 671" })),
      mode: "Solo",
      actions: [{ label: "Next mission", variant: "primary" }],
      onClose: vi.fn(),
    });

    expect(menu.el.querySelector(".result-banner")?.textContent).toBe("Cleared");
    expect(menu.el.querySelector(".result-banner.win")).not.toBeNull();
    expect(menu.el.querySelector(".result-title")?.textContent).toBe("Mission clear");
    expect(menu.el.querySelector(".result-mode")?.textContent).toBe("Solo");
    expect(menu.el.querySelector(".result-lines")?.textContent).toContain("Score 671");
    expect(menu.el.querySelector(".result-action.primary")?.textContent).toBe("Next mission");
  });

  it("renders an optional structured details block", () => {
    const details = h(
      "dl",
      { class: "result-stats" },
      h("dt", { text: "KILLS" }),
      h("dd", { text: "12" }),
    );
    const menu = new ResultMenu({
      title: "Game over",
      details,
      onClose: vi.fn(),
    });
    expect(menu.el.querySelector(".result-stats dd")?.textContent).toBe("12");
    expect(menu.el.querySelector(".result-heading")?.nextElementSibling).toBe(details);
  });

  it("closes before running an action unless close is false", () => {
    const order: string[] = [];
    const onClose = vi.fn(() => order.push("close"));
    const menu = new ResultMenu({
      title: "Mission clear",
      actions: [
        { label: "Next", onClick: () => order.push("next") },
        { label: "Stay", close: false, onClick: () => order.push("stay") },
      ],
      onClose,
    });

    const buttons = [...menu.el.querySelectorAll<HTMLButtonElement>(".result-action")];
    buttons[0]?.click();
    expect(order).toEqual(["close", "next"]);
    buttons[1]?.click();
    expect(order).toEqual(["close", "next", "stay"]);
    expect(onClose).toHaveBeenCalledOnce();
  });

  it("offers Continue when the legacy dialog had no actions", () => {
    const onClose = vi.fn();
    const menu = new ResultMenu({ title: "Game over", onClose });
    menu.el.querySelector<HTMLButtonElement>(".result-action")?.click();
    expect(onClose).toHaveBeenCalledOnce();
  });
});

describe("shared Go Home action", () => {
  const labels = (menu: ResultMenu): string[] =>
    [...menu.el.querySelectorAll(".result-action")].map((button) => button.textContent ?? "");

  it("becomes the primary action on a loss", () => {
    const menu = new ResultMenu({
      title: "Game over",
      actions: [{ label: "Retry", variant: "primary" }],
      onHome: vi.fn(),
      onClose: vi.fn(),
    });
    expect(labels(menu)).toEqual(["Retry", "Go Home"]);
    expect(menu.el.querySelectorAll(".result-action.primary")).toHaveLength(1);
    expect(menu.el.querySelector(".result-action.primary")?.textContent).toBe("Go Home");
  });

  it("sits before the primary action on a win", () => {
    const menu = new ResultMenu({
      title: "Stage clear",
      actions: [{ label: "Replay" }, { label: "Next stage", variant: "primary" }],
      onHome: vi.fn(),
      onClose: vi.fn(),
    });
    expect(labels(menu)).toEqual(["Replay", "Go Home", "Next stage"]);
  });

  it("is the only action when the game has none", () => {
    const onHome = vi.fn();
    const menu = new ResultMenu({ title: "Summary", onHome, onClose: vi.fn() });
    expect(labels(menu)).toEqual(["Go Home"]);
    menu.el.querySelector<HTMLButtonElement>(".result-action")?.click();
    expect(onHome).toHaveBeenCalledOnce();
  });

  it("does not duplicate a game's own Home action", () => {
    const menu = new ResultMenu({
      title: "Game over",
      actions: [{ label: "Home" }],
      onHome: vi.fn(),
      onClose: vi.fn(),
    });
    expect(labels(menu)).toEqual(["Home"]);
  });
});
