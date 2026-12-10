import { describe, expect, it } from "vitest";
import { checkCaseData, clearCaseCache, caseForLevel, generateEndlessCase, solveCase } from "./case";
import { LEVEL_SPECS } from "./data";
import { correctTimelineOrder, type DeductionId } from "./logic";
import { DetectiveSession } from "./session";

describe("little-detective legacy data", () => {
  it("keeps all 100 authored case specs intact", () => {
    expect(LEVEL_SPECS).toHaveLength(100);
    LEVEL_SPECS.forEach((spec, position) => {
      expect(spec.id, `spec ${position + 1}`).toBe(position + 1);
      expect(new Set(spec.cast).size, `spec ${spec.id}`).toBe(4);
      expect(spec.cast, `spec ${spec.id}`).toContain(spec.culprit);
      expect(spec.keyTypes).toHaveLength(3);
      expect(spec.exon).toHaveLength(2);
      expect(spec.claims).toHaveLength(4);
      expect(spec.tDisp).toHaveLength(4);
      expect(spec.time).toBeGreaterThan(0);
    });
  });

  it("builds deterministic cases from the same seed", () => {
    clearCaseCache();
    const first = caseForLevel(1);
    clearCaseCache();
    const second = caseForLevel(1);
    expect(second).toEqual(first);
    expect(first.title).toBe("The Vanishing Cake");
    expect(first.suspects.map((suspect) => suspect.id)).toEqual(["ivy", "gigi", "theo", "priya"]);
    expect(first.culpritId).toBe("priya");
    expect(first.hotspots).toHaveLength(8);
    expect(first.hotspots.filter((hotspot) => hotspot.clue.key)).toHaveLength(3);
    expect(first.targetIds).toHaveLength(5);
    expect(first.map.rooms).toHaveLength(11);
    expect(first.map.supportClueIds).toHaveLength(2);
  });

  it("has exactly one key-clue match per case", () => {
    for (let index = 1; index <= 100; index += 1) {
      const caseFile = caseForLevel(index);
      const solution = solveCase(caseFile);
      expect(solution.ok, `level ${index}`).toBe(true);
      expect(solution.counts[caseFile.culpritId], `level ${index}`).toBeGreaterThanOrEqual(2);
      for (const suspect of caseFile.suspects) {
        if (suspect.id !== caseFile.culpritId) expect(solution.counts[suspect.id], `level ${index} ${suspect.id}`).toBe(0);
      }
      expect(checkCaseData(caseFile).ok, `level ${index}`).toBe(true);
    }
  }, 60_000);

  it("keeps the legacy timeline order", () => {
    const caseFile = caseForLevel(1);
    expect(correctTimelineOrder(caseFile.timeline)).toEqual(["t0", "t1", "t2", "t3"]);
    expect(caseFile.timeline.map((event) => event.time)).toEqual(["7:50 PM", "8:05 PM", "8:15 PM", "8:30 PM"]);
    expect(new Set(caseFile.timelineDisplay).size).toBe(4);
  });

  it("generates deterministic endless cases", () => {
    const first = generateEndlessCase(101);
    const second = generateEndlessCase(101);
    expect(second).toEqual(first);
    expect(first.endless).toBe(true);
    expect(first.levelNum).toBe(101);
    expect(checkCaseData(first).ok).toBe(true);
    expect(generateEndlessCase(500).timeLimit).toBeLessThan(first.timeLimit);
  });
});

describe("little-detective session", () => {
  function linkAndConfirm(session: DetectiveSession, stage: DeductionId): void {
    session.dispatch({ t: "link-stage", eid: "e-loc", sid: stage });
    session.dispatch({ t: "confirm-stage", id: stage });
    expect(session.state.stages[stage].status, stage).toBe("confirmed");
  }

  it("plays one full case through all seven stages", () => {
    clearCaseCache();
    const session = new DetectiveSession();
    const state = session.state;
    const caseFile = session.caseFile;

    session.dispatch({ t: "begin" });
    expect(state.phase).toBe("play");

    // WHERE: pick the two supporting clues, place all four suspects, mark the room.
    session.dispatch({ t: "stage-open", id: "where" });
    for (const clueId of caseFile.map.supportClueIds) session.dispatch({ t: "clue-toggle", cid: clueId });
    for (const suspect of caseFile.suspects) {
      const spot = caseFile.map.suspectSpots.find((entry) => entry.sid === suspect.id);
      expect(spot).toBeDefined();
      session.dispatch({ t: "place-suspect", sid: suspect.id, room: spot?.roomId ?? "" });
    }
    session.dispatch({ t: "check-positions" });
    expect(state.positionsOk).toBe(true);
    session.dispatch({ t: "map-pick", room: caseFile.map.answerRoom });
    expect(state.stages.where.status).toBe("completed");
    linkAndConfirm(session, "where");

    // WHAT: find all target objects.
    session.dispatch({ t: "stage-open", id: "what" });
    for (const targetId of caseFile.targetIds) session.dispatch({ t: "hidden-search", hid: targetId });
    expect(state.stages.what.status).toBe("completed");
    linkAndConfirm(session, "what");

    // WHEN: reconstruct the timeline.
    session.dispatch({ t: "stage-open", id: "when" });
    for (const eventId of correctTimelineOrder(caseFile.timeline)) session.dispatch({ t: "timeline-pick", eid: eventId });
    session.dispatch({ t: "timeline-submit" });
    expect(state.stages.when.status).toBe("completed");
    linkAndConfirm(session, "when");

    // WHO: clear the three innocent suspects, then mark the culprit.
    session.dispatch({ t: "stage-open", id: "who" });
    for (const suspect of caseFile.suspects) {
      if (suspect.id === caseFile.culpritId) continue;
      session.dispatch({ t: "who-mark", sid: suspect.id, mark: "cleared" });
    }
    session.dispatch({ t: "who-mark", sid: caseFile.culpritId, mark: "suspect" });
    expect(state.stages.who.status).toBe("completed");
    linkAndConfirm(session, "who");

    // HOW: fill the elimination grid with one Y and the rest N.
    session.dispatch({ t: "stage-open", id: "how" });
    for (const row of caseFile.grid.rows) {
      for (const col of caseFile.grid.cols) {
        const want = row.id === caseFile.grid.answerRow && col.id === caseFile.grid.answerCol ? "Y" : "N";
        const presses = want === "Y" ? 1 : 2;
        for (let press = 0; press < presses; press += 1) {
          session.dispatch({ t: "grid-mark", row: row.id, col: col.id });
        }
      }
    }
    session.dispatch({ t: "grid-check" });
    expect(state.stages.how.status).toBe("completed");
    linkAndConfirm(session, "how");

    // WHY: connect trace -> person -> motive and item -> motive.
    session.dispatch({ t: "stage-open", id: "why" });
    for (const link of caseFile.motive.links) {
      session.dispatch({ t: "motive-pick", nid: link.a });
      session.dispatch({ t: "motive-pick", nid: link.b });
    }
    session.dispatch({ t: "motive-check" });
    expect(state.stages.why.status).toBe("completed");
    linkAndConfirm(session, "why");

    // FINAL: name the culprit and close.
    session.dispatch({ t: "stage-open", id: "final" });
    state.finalPick = caseFile.culpritId;
    session.dispatch({ t: "final-close", sid: caseFile.culpritId });

    expect(state.phase).toBe("result");
    expect(state.result?.ok).toBe(true);
    expect(state.score).toBeGreaterThan(0);
    expect(session.bestScore).toBeGreaterThan(0);
    expect(state.progress.unlocked).toBe(2);
  }, 60_000);

  it("fails the case when the clock runs out", () => {
    const session = new DetectiveSession();
    session.dispatch({ t: "begin" });
    for (let tick = 0; tick < 300; tick += 1) session.dispatch({ t: "tick" });
    expect(session.state.timeLeft).toBe(0);
    expect(session.state.phase).toBe("result");
    expect(session.state.result?.ok).toBe(false);
  });

  it("restarts the same level and keeps cheats in the legacy shape", () => {
    const session = new DetectiveSession();
    session.dispatch({ t: "begin" });
    session.dispatch({ t: "cheat", key: "unlock" });
    expect(session.state.cheats.unlock).toBe(true);
    expect(session.state.cheated).toBe(true);
    expect(Object.values(session.state.stages).every((stage) => stage.status !== "locked")).toBe(true);
    session.dispatch({ t: "restart" });
    expect(session.state.levelNum).toBe(1);
    expect(session.state.phase).toBe("brief");
    expect(session.state.cheats.unlock).toBe(false);
    expect(session.state.score).toBe(0);
  });

  it("collects every scene object with the legacy cheat", () => {
    const session = new DetectiveSession();
    session.dispatch({ t: "begin" });
    session.dispatch({ t: "cheat-collect" });
    expect(session.state.found).toHaveLength(8);
    expect(session.state.hints.when).toBe(true);
    expect(session.state.hints.why).toBe(true);
  });

  it("saves progress under gamespace.v2.little-detective only", () => {
    const store = new Map<string, string>();
    const original = (globalThis as Record<string, unknown>).localStorage;
    Object.defineProperty(globalThis, "localStorage", {
      configurable: true,
      value: {
        getItem: (key: string) => store.get(key) ?? null,
        setItem: (key: string, value: string) => store.set(key, value),
        removeItem: (key: string) => store.delete(key),
      },
    });
    try {
      const session = new DetectiveSession();
      session.dispatch({ t: "begin" });
      session.dispatch({ t: "cheat-solve" });
      expect(session.state.result?.ok).toBe(true);
      expect(store.has("gamespace.v2.little-detective")).toBe(true);
      expect(store.has("littleDetectiveCampaign_v1")).toBe(false);
      expect(store.has("littleDetectiveBest")).toBe(false);
    } finally {
      if (original === undefined) delete (globalThis as Record<string, unknown>).localStorage;
      else Object.defineProperty(globalThis, "localStorage", { configurable: true, value: original });
    }
  });
});
