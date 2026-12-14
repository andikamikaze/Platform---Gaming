import { describe, expect, it } from "vitest";
import { parseRoute } from "./router";

describe("parseRoute", () => {
  it("maps the root hash to the overview", () => {
    expect(parseRoute("")).toEqual({ name: "overview" });
    expect(parseRoute("#/")).toEqual({ name: "overview" });
  });

  it("parses the bare desktop route", () => {
    expect(parseRoute("#/desktop")).toEqual({ name: "desktop" });
  });

  it("parses the workspace pages", () => {
    expect(parseRoute("#/library")).toEqual({ name: "library" });
    expect(parseRoute("#/play")).toEqual({ name: "play-hub" });
    expect(parseRoute("#/rooms")).toEqual({ name: "rooms" });
    expect(parseRoute("#/progress")).toEqual({ name: "progress" });
    expect(parseRoute("#/settings")).toEqual({ name: "settings" });
    expect(parseRoute("#/help")).toEqual({ name: "help" });
  });

  it("parses community views", () => {
    expect(parseRoute("#/community")).toEqual({ name: "community", view: null });
    expect(parseRoute("#/community/events")).toEqual({ name: "community", view: "events" });
    expect(parseRoute("#/community/nope")).toEqual({ name: "not-found", path: "/community/nope" });
  });

  it("parses dev and play routes", () => {
    expect(parseRoute("#/audit")).toEqual({ name: "audit" });
    expect(parseRoute("#/smoke")).toEqual({ name: "smoke" });
    expect(parseRoute("#/play/water-sort")).toEqual({ name: "play", id: "water-sort" });
  });

  it("falls back to not-found for unknown paths", () => {
    expect(parseRoute("#/nope")).toEqual({ name: "not-found", path: "/nope" });
    expect(parseRoute("#/game/water-sort")).toEqual({ name: "not-found", path: "/game/water-sort" });
    expect(parseRoute("#/play/Not Valid")).toEqual({ name: "not-found", path: "/play/Not Valid" });
  });
});
