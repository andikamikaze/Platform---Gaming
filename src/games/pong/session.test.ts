// @vitest-environment happy-dom
import { beforeEach, describe, expect, it } from "vitest";
import { H, NO_INPUT, R, W } from "./logic";
import { PongSession } from "./session";

describe("pong session", () => {
  beforeEach(() => localStorage.clear());

  it("starts at level 1 and saves progress when the player wins", () => {
    const session = new PongSession({}, { random: () => 0.5 });
    expect(session.levelIndex).toBe(1);

    session.state.phase = "play";
    session.state.score = [session.target - 1, 0];
    session.state.ball = { x: W + R * 3 + 1, y: H / 2, dx: 1, dy: 0 };
    session.advance(0.001, NO_INPUT);

    expect(session.over).toBe(true);
    expect(session.state.winner).toBe(0);
    const saved = JSON.parse(
      localStorage.getItem("gamespace.v2.pong") ?? "{}",
    ) as { level?: number; best?: number };
    expect(saved.level).toBe(2);
    expect(saved.best).toBe(2);

    const next = new PongSession({}, { random: () => 0.5 });
    expect(next.levelIndex).toBe(2);
  });

  it("does not save progress on a cheat win", () => {
    const session = new PongSession({}, { random: () => 0.5 });
    session.cheatWin();
    expect(session.over).toBe(true);
    expect(localStorage.getItem("gamespace.v2.pong")).toBeNull();
  });

  it("tags a match as cheated when a cheat is toggled", () => {
    const session = new PongSession({}, { random: () => 0.5 });
    expect(session.cheated).toBe(false);
    expect(session.toggleCheat("slowmo")).toBe(true);
    expect(session.cheated).toBe(true);
  });

  it("navigates levels and restarts in place", () => {
    const session = new PongSession({}, { random: () => 0.5 });
    expect(session.goTo(50)).toBe(true);
    expect(session.levelIndex).toBe(50);
    session.next();
    expect(session.levelIndex).toBe(51);
    session.previous();
    expect(session.levelIndex).toBe(50);
    session.restart();
    expect(session.levelIndex).toBe(50);
    expect(session.state.phase).toBe("serve");
    expect(session.goTo(0)).toBe(false);
  });
});
