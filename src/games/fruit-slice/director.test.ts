import { describe, expect, it } from "vitest";
import {
  DIRECTOR_BANDS,
  MAX_ACTIVE_ITEMS,
  directorBand,
  planWave,
  type WavePlan,
} from "./director";
import { makeRng, type TargetFruitKind } from "./logic";

function plan(score: number, seed: number, activeItems = 0, recentKinds: TargetFruitKind[] = []): WavePlan {
  return planWave({ score, rng: makeRng(seed), activeItems, recentKinds });
}

function fruitXs(wave: WavePlan): number[] {
  return wave.items.filter((item) => item.kind !== "bomb").map((item) => item.x);
}

describe("fruit-slice launch director", () => {
  it("maps scores onto the expanded bands", () => {
    expect(directorBand(0).minScore).toBe(0);
    expect(directorBand(499).minScore).toBe(0);
    expect(directorBand(500).minScore).toBe(500);
    expect(directorBand(999).minScore).toBe(500);
    expect(directorBand(1000).minScore).toBe(1000);
    expect(directorBand(2499).minScore).toBe(2000);
    expect(directorBand(2500).minScore).toBe(2500);
    expect(directorBand(3999).minScore).toBe(3500);
    expect(directorBand(4000).minScore).toBe(4000);
    expect(directorBand(9999).minScore).toBe(4500);
    expect(DIRECTOR_BANDS[DIRECTOR_BANDS.length - 1]?.fruitMax).toBe(8);
  });

  it("throws more fruit as the score climbs", () => {
    const low = plan(0, 11);
    const high = plan(4600, 11);
    expect(low.items.filter((item) => item.kind !== "bomb").length).toBeLessThanOrEqual(3);
    expect(high.items.filter((item) => item.kind !== "bomb").length).toBeGreaterThanOrEqual(6);
  });

  it("keeps fruit count, bomb cap, speed and interval inside the band", () => {
    for (const score of [0, 700, 1200, 1800, 2200, 2700, 3200, 3700, 4200, 4800]) {
      for (let seed = 1; seed <= 40; seed += 1) {
        const wave = plan(score, seed);
        const band = directorBand(score);
        const fruits = wave.items.filter((item) => item.kind !== "bomb");
        const bombs = wave.items.filter((item) => item.kind === "bomb");
        expect(fruits.length).toBeGreaterThanOrEqual(band.fruitMin);
        expect(fruits.length).toBeLessThanOrEqual(band.fruitMax);
        expect(bombs.length).toBeLessThanOrEqual(band.maxBombs);
        expect(band.patterns).toContain(wave.pattern);
        expect(wave.interval).toBeGreaterThanOrEqual(band.interval * (1 - band.jitter) - 1e-9);
        expect(wave.interval).toBeLessThanOrEqual(band.interval * (1 + band.jitter) + 1e-9);
        for (const item of wave.items) expect(item.speed).toBeGreaterThan(0.5);
      }
    }
  });

  it("never places a bomb on top of a fruit", () => {
    for (const score of [1200, 2200, 3200, 4200, 4800]) {
      for (let seed = 1; seed <= 80; seed += 1) {
        const wave = plan(score, seed);
        const xs = fruitXs(wave);
        for (const bomb of wave.items.filter((item) => item.kind === "bomb")) {
          const nearest = xs.length ? Math.min(...xs.map((x) => Math.abs(x - bomb.x))) : Infinity;
          expect(nearest).toBeGreaterThanOrEqual(score <= 1200 ? 50 : 25);
        }
      }
    }
  });

  it("never throws the same fruit four times in a row", () => {
    let recent: TargetFruitKind[] = [];
    let streak = 0;
    let previous: TargetFruitKind | null = null;
    for (let waveIndex = 0; waveIndex < 40; waveIndex += 1) {
      const wave = plan(3000, waveIndex + 1, 0, recent);
      for (const item of wave.items) {
        if (item.kind === "bomb") continue;
        const kind = item.kind as TargetFruitKind;
        streak = kind === previous ? streak + 1 : 1;
        previous = kind;
        expect(streak).toBeLessThanOrEqual(3);
      }
      recent = [
        ...recent,
        ...wave.items.filter((item) => item.kind !== "bomb").map((item) => item.kind as TargetFruitKind),
      ].slice(-6);
    }
  });

  it("requires more distinct fruit kinds at higher scores", () => {
    for (let seed = 1; seed <= 60; seed += 1) {
      const wave = plan(3000, seed);
      const kinds = new Set(wave.items.filter((item) => item.kind !== "bomb").map((item) => item.kind));
      expect(kinds.size).toBeGreaterThanOrEqual(3);
    }
  });

  it("sheds a fruit and all bombs when the board is full", () => {
    const wave = plan(4800, 9, MAX_ACTIVE_ITEMS);
    const band = directorBand(4800);
    const fruits = wave.items.filter((item) => item.kind !== "bomb").length;
    expect(fruits).toBeGreaterThanOrEqual(1);
    expect(fruits).toBeLessThanOrEqual(band.fruitMax);
    expect(wave.items.filter((item) => item.kind === "bomb")).toHaveLength(0);
  });
});
