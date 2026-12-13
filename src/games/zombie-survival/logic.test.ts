import { describe, expect, it } from "vitest";
import {
  COLS,
  NO_INPUT,
  SKILLS,
  arenaConnected,
  cheatAction,
  computeStats,
  createRun,
  generateLevel,
  inSwingArc,
  mulberry32,
  pickDraft,
  pickDraftOption,
  stepRun,
  tryDash,
  type InputState,
  type RunState,
} from "./logic";
import { CAMPAIGN_LEVELS, generateEndlessLevel, levelConfig } from "./levels";

/** Simple reference bot: close in, swing, back off during a wind-up. */
function botInput(run: RunState): InputState {
  const me = run.players[0];
  if (!me) return NO_INPUT;
  let target: { x: number; y: number } | null = null;
  let best = 400;
  for (const zombie of run.zombies) {
    if (zombie.dead) continue;
    const d = Math.hypot(zombie.x - me.x, zombie.y - me.y);
    if (d < best) {
      best = d;
      target = zombie;
    }
  }
  if (!target) return NO_INPUT;
  const dx = target.x - me.x;
  const dy = target.y - me.y;
  const d = Math.hypot(dx, dy) || 1;
  const winding = run.zombies.some(
    (zombie) => !zombie.dead && zombie.st === "windup" && Math.hypot(zombie.x - me.x, zombie.y - me.y) < 90,
  );
  const flee = winding || me.hp < 25;
  return {
    mx: (flee ? -dx : dx) / d,
    my: (flee ? -dy : dy) / d,
    aim: null,
    atk: d < 90,
    aimMode: "auto",
  };
}

describe("zombie-survival rules", () => {
  it("generates deterministic connected arenas", () => {
    for (const seed of [1, 42, 0xc0de001, 0xdeadbeef]) {
      const first = generateLevel(seed);
      expect(generateLevel(seed)).toEqual(first);
      expect(arenaConnected(first)).toBe(true);
      expect(first.open).toHaveLength(COLS * (480 / 40));
      expect(first.open.some((cell) => cell === 0)).toBe(true);
    }
  });

  it("stacks stats exactly like the legacy formulas", () => {
    const empty = computeStats({});
    expect(empty.maxHp).toBe(100);
    expect(empty.dmgMul).toBe(1);
    expect(empty.orbits).toBe(0);
    const powered = computeStats({ power: 3, vital: 2, frenzy: 2, wide: 1, dash: 2 });
    expect(powered.dmgMul).toBeCloseTo(Math.pow(1.18, 3));
    expect(powered.maxHp).toBe(140);
    expect(powered.cdMul).toBeCloseTo(0.81);
    expect(powered.arcAdd).toBe(10);
    expect(powered.rangeAdd).toBe(5);
    expect(powered.dashCd).toBeCloseTo(2 * Math.pow(0.85, 2));
  });

  it("drafts three unique skills deterministically", () => {
    const first = pickDraft(mulberry32(7));
    const second = pickDraft(mulberry32(7));
    expect(first).toEqual(second);
    expect(first).toHaveLength(3);
    expect(new Set(first).size).toBe(3);
    for (const id of first) expect(SKILLS.some((skill) => skill.id === id)).toBe(true);
  });

  it("checks swing arcs", () => {
    expect(inSwingArc(0, 0, 0, 30, 0, 50, 45)).toBe(true);
    expect(inSwingArc(0, 0, 0, 0, 30, 50, 45)).toBe(false);
    expect(inSwingArc(0, 0, 0, 60, 0, 50, 45)).toBe(false);
    expect(inSwingArc(0, 0, 0, 0, 30, 50, 90)).toBe(true);
  });

  it("keeps 100 static levels and a deterministic endless generator", () => {
    expect(CAMPAIGN_LEVELS).toBe(100);
    expect(levelConfig(1).name).toBe("First Bite");
    expect(levelConfig(101)).toEqual(generateEndlessLevel(101));
    expect(generateEndlessLevel(101)).toEqual(generateEndlessLevel(101));
    expect(generateEndlessLevel(101).endless).toBe(true);
  });

  it("clears level 1 with a kiting bot", () => {
    const run = createRun({ level: levelConfig(1), levelNum: 1, seed: 12345 });
    let steps = 0;
    const maxSteps = 60 * 90;
    while (run.over === null && run.clearedLevel === null && steps < maxSteps) {
      if (run.phase === "draft" && run.draft) {
        const option = run.draft.options[0];
        if (option) pickDraftOption(run, option);
      } else {
        stepRun(run, 1 / 60, botInput(run));
        if (run.zombies.length && run.players[0] && run.players[0].dashCd <= 0 && run.players[0].hp < 60) {
          tryDash(run, run.players[0]);
        }
      }
      steps += 1;
    }
    expect(run.over).toBeNull();
    expect(run.clearedLevel).toBe(1);
    expect(run.kills).toBeGreaterThanOrEqual(4);
  });

  it("opens a skill draft after a wave is cleared and applies the pick", () => {
    const run = createRun({ level: levelConfig(1), levelNum: 1, seed: 99 });
    stepRun(run, 1 / 60, NO_INPUT);
    expect(cheatAction(run, "skip")).toBe(true);
    stepRun(run, 1 / 60, NO_INPUT);
    expect(run.phase).toBe("draft");
    expect(run.draft?.options).toHaveLength(3);
    const option = run.draft?.options[0];
    expect(option).toBeDefined();
    if (!option) return;
    expect(pickDraftOption(run, option)).toBe(true);
    expect(run.phase).toBe("fight");
    expect(run.players[0]?.skills[option] ?? 0).toBeGreaterThanOrEqual(1);
  });

  it("spawns a boss through the cheat action", () => {
    const run = createRun({ level: levelConfig(1), levelNum: 1, seed: 5 });
    expect(cheatAction(run, "boss")).toBe(true);
    expect(run.bossId).not.toBeNull();
    expect(run.zombies.some((zombie) => zombie.type === "boss")).toBe(true);
  });
});
