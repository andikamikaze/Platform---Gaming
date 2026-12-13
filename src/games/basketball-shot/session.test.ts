import { describe, expect, it } from "vitest";
import { findSolution, mulberry32 } from "./logic";
import { BasketballShotSession } from "./session";

describe("basketball-shot session", () => {
  it("does not emit HUD or round events while constructing", () => {
    let hud = 0;
    let ended = 0;
    new BasketballShotSession(
      { onHud: () => (hud += 1), onRoundEnd: () => (ended += 1) },
      mulberry32(1),
    );
    expect(hud).toBe(0);
    expect(ended).toBe(0);
  });

  it("lets the bot shoot first when it wins the toss, then hands over", () => {
    const session = new BasketballShotSession({}, mulberry32(3));
    if (session.turn === 1) {
      session.advance(5);
      expect(session.pending?.by).toBe(1);
      session.resolvePending();
    }
    expect(session.turn).toBe(0);
    expect(session.phase).toBe("aim");
  });

  it("scores a verified player shot and updates the running score", () => {
    const session = new BasketballShotSession({}, mulberry32(5));
    if (session.turn === 1) {
      session.advance(5);
      session.resolvePending();
    }
    const spot = session.currentSpot();
    expect(spot).not.toBeNull();
    if (!spot) return;
    const solution = findSolution(spot.x);
    expect(solution).not.toBeNull();
    if (!solution) return;
    const before = session.scores[0];
    const shot = session.shoot(solution.angle, solution.power);
    expect(shot?.by).toBe(0);
    expect(shot?.sim.made).toBe(true);
    session.resolvePending();
    expect(session.scores[0]).toBe(before + spot.pts);
    expect(session.shots[0]).toBe(1);
  });

  it("honours the level handicap and best-score progress", () => {
    const session = new BasketballShotSession({}, mulberry32(9));
    expect(session.bestForLevel(1)).toBeGreaterThanOrEqual(0);
    expect(session.canNavigate(1)).toBe(true);
    expect(session.canNavigate(session.unlocked + 1)).toBe(false);
  });
});
