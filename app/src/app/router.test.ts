import { describe, expect, it } from "vitest";
import { parseRoute } from "./router";

describe("parseRoute", () => {
  it("maps the root hash to the dashboard", () => {
    expect(parseRoute("")).toEqual({ name: "dashboard" });
    expect(parseRoute("#/")).toEqual({ name: "dashboard" });
  });

  it("parses audit, smoke and game routes", () => {
    expect(parseRoute("#/audit")).toEqual({ name: "audit" });
    expect(parseRoute("#/smoke")).toEqual({ name: "smoke" });
    expect(parseRoute("#/game/water-sort")).toEqual({ name: "game", id: "water-sort" });
    expect(parseRoute("#/play/water-sort")).toEqual({ name: "play", id: "water-sort" });
  });

  it("falls back to not-found for unknown paths", () => {
    expect(parseRoute("#/nope")).toEqual({ name: "not-found", path: "/nope" });
    expect(parseRoute("#/game/Not Valid")).toEqual({ name: "not-found", path: "/game/Not Valid" });
  });
});
