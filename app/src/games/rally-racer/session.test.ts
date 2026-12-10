import { describe, expect, it } from "vitest";
import { RallySession } from "./session";

describe("rally-racer session", () => {
  it("does not emit HUD events from the constructor", () => {
    let hud = 0;
    const session = new RallySession({
      onHud: () => {
        hud += 1;
      },
    });
    expect(hud).toBe(0);
    expect(session.levelIndex).toBe(1);
    expect(session.player).toBeDefined();
    expect(session.cars.length).toBeGreaterThanOrEqual(1);
    expect(session.track.par).not.toBeNull();
  });

  it("finishes a campaign lap with the auto-steer assist", () => {
    const results: string[] = [];
    const session = new RallySession({ onResult: (result) => results.push(result.mode) });
    session.toggleCheat("assist");
    session.setControls({ steer: 0, gas: true, brake: false, nitro: false, hand: false });
    let guard = 0;
    while (session.phase !== "done" && guard < 8000) {
      session.advance(100);
      guard += 1;
    }
    expect(session.phase).toBe("done");
    expect(results).toEqual(["campaign"]);
  }, 60_000);

  it("locks endless stages until they are unlocked", () => {
    const session = new RallySession();
    expect(session.canNavigate(100)).toBe(true);
    expect(session.canNavigate(101)).toBe(false);
    expect(session.goTo(101)).toBe(false);
    expect(session.goTo(100)).toBe(true);
    expect(session.levelIndex).toBe(100);
    expect(session.endless).toBe(false);
  });

  it("switches modes without advancing the campaign", () => {
    const session = new RallySession({}, { dateKey: () => "2026-12-10" });
    session.setMode("daily");
    expect(session.mode).toBe("daily");
    expect(session.levelIndex).toBe(1);
    expect(session.unlocked).toBe(1);
    expect(session.modeInfo.short).toBe("Daily");
  });
});
