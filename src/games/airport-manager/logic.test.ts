import { describe, expect, it } from "vitest";
import {
  forceDepart,
  gateBusy,
  generateEndless,
  greedySolvable,
  makeState,
  mulberry32,
  pickAutoClear,
  runwayBusy,
  stepWorld,
  tryClear,
  validateAirportLevel,
  type FlightSpec,
} from "./logic";
import { airportCampaign, levelConfig } from "./levels";

function legacyFlight(index: number): FlightSpec {
  const flight = levelConfig(1).flights[index];
  if (!flight) throw new Error(`Level 1 is missing flight ${index}`);
  return flight;
}

describe("airport manager rules", () => {
  it("builds a shift from the first legacy level", () => {
    const state = makeState(levelConfig(1), 1);
    expect(state.total).toBe(4);
    expect(state.queue).toHaveLength(4);
    expect(state.planes).toHaveLength(0);
    expect(state.layout.id).toBe("hub");
    expect(state.layout.runways).toHaveLength(2);
    expect(state.layout.gates).toHaveLength(3);
  });

  it("spawns flights into the holding pattern over time", () => {
    const state = makeState(levelConfig(1), 1);
    stepWorld(state, 120);
    expect(state.planes).toHaveLength(0);
    stepWorld(state, 120);
    stepWorld(state, 120);
    stepWorld(state, 120);
    stepWorld(state, 120);
    stepWorld(state, 120);
    stepWorld(state, 120);
    stepWorld(state, 120);
    stepWorld(state, 120);
    stepWorld(state, 120);
    stepWorld(state, 120);
    stepWorld(state, 120);
    stepWorld(state, 120);
    stepWorld(state, 120);
    expect(state.planes).toHaveLength(1);
    expect(state.planes[0]?.phase).toBe("holding");
  });

  it("only clears a landing when a runway and a gate are both free", () => {
    const base = levelConfig(1);
    const state = makeState(
      {
        ...base,
        flights: [
          { ...legacyFlight(0), gap: 100 },
          { ...legacyFlight(1), gap: 100 },
        ],
      },
      1,
    );
    stepWorld(state, 120);
    stepWorld(state, 120);
    expect(state.planes).toHaveLength(2);
    const [first, second] = state.planes;
    expect(first && second).toBeTruthy();
    if (!first || !second) return;

    expect(tryClear(state, first.id, 0, 0)).toBe(true);
    expect(first.phase).toBe("cleared");
    expect(runwayBusy(state, 0)).toBe(true);
    expect(gateBusy(state, 0)).toBe(true);

    expect(tryClear(state, second.id, 0, 1)).toBe(false); // runway taken
    expect(tryClear(state, second.id, 1, 0)).toBe(false); // gate taken
    expect(tryClear(state, second.id, 1, 1)).toBe(true);

    expect(forceDepart(state, second.id)).toBe("no"); // not parked yet
    expect(pickAutoClear(state)).toBeNull(); // only one gate left, no holding planes
  });

  it("flags a runway collision when a parked plane departs into traffic", () => {
    const base = levelConfig(1);
    const state = makeState(
      {
        ...base,
        flights: [
          { ...legacyFlight(0), gap: 100 },
          { ...legacyFlight(1), gap: 100 },
        ],
      },
      1,
    );
    stepWorld(state, 120);
    stepWorld(state, 120);
    const [first, second] = state.planes;
    if (!first || !second) throw new Error("expected two planes");
    first.phase = "ready";
    first.runway = 0;
    first.gate = 0;
    second.phase = "approach";
    second.runway = 0;
    second.gate = 1;
    expect(forceDepart(state, first.id)).toBe("collision");
    expect(state.result?.reason).toBe("collision");
  });

  it("diverts a flight whose patience runs out and ends the shift on too many delays", () => {
    const base = levelConfig(1);
    const first = legacyFlight(0);
    const state = makeState(
      { ...base, maxDelays: 1, flights: [{ ...first, patience: 300, gap: 100 }] },
      1,
    );
    for (let i = 0; i < 20 && !state.result; i += 1) stepWorld(state, 100);
    expect(state.diverted).toBe(1);
    expect(state.delays).toBe(1);
    expect(state.result?.reason).toBe("delays");
  });

  it("wins the first shift with the greedy autopilot", () => {
    expect(greedySolvable(levelConfig(1))).toBe(true);
  });

  it("generates deterministic endless levels with a seeded RNG", () => {
    const first = generateEndless(101);
    const second = generateEndless(101);
    expect(first).toEqual(second);
    expect(first.flights.length).toBeGreaterThanOrEqual(9);
    expect(first.targetHandled).toBe(first.flights.length);
    expect(validateAirportLevel(first)).toEqual([]);
    expect(generateEndless(105)).not.toEqual(first);
  });

  it("uses a reproducible mulberry32 stream", () => {
    const a = mulberry32(1234);
    const b = mulberry32(1234);
    for (let i = 0; i < 5; i += 1) expect(a()).toBe(b());
  });

  it("validates level payloads", () => {
    for (const level of airportCampaign.levels) {
      expect(validateAirportLevel(level.data), level.id).toEqual([]);
    }
    const base = levelConfig(1);
    expect(validateAirportLevel({ ...base, layout: "nope" })).not.toEqual([]);
    expect(validateAirportLevel({ ...base, flights: [] })).not.toEqual([]);
    expect(validateAirportLevel({ ...base, targetHandled: 999 })).not.toEqual([]);
    expect(validateAirportLevel({ ...base, maxDelays: 0 })).not.toEqual([]);
  });
});
