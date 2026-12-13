import { describe, expect, it } from "vitest";
import {
  ARENA_DEFS,
  BR,
  FIGHTERS,
  NO_COMMAND,
  PR,
  type Command,
  botCmd,
  buildArenaLayout,
  circleOBB,
  collideWalls,
  createMatch,
  defaultSettings,
  dist,
  fighterAt,
  forceGoal,
  formatClock,
  generateCampaignLevel,
  isLevelSolvable,
  levelProblems,
  matchWinner,
  mulberry32,
  resetRound,
  stepSim,
  timerText,
} from "./logic";
import { arenaBattleCampaign } from "./levels";

function makeMatch(seed = 7, levelIndex = 1) {
  const level = arenaBattleCampaign.levels[levelIndex - 1]?.data ?? generateCampaignLevel(levelIndex);
  const arena = buildArenaLayout(level.arena, (level.id - 1) % 7, 0.25);
  const settings = defaultSettings();
  settings.humans = 1;
  return createMatch({
    settings,
    picks: [0, level.foe[0], 2, level.foe[1]],
    levelDef: level,
    arena,
    random: mulberry32(seed),
  });
}

describe("arena layout", () => {
  it("is deterministic for the same arena, pattern and seed", () => {
    const a = buildArenaLayout(2, 3, 0.123456);
    const b = buildArenaLayout(2, 3, 0.123456);
    expect(a).toEqual(b);
    expect(a.patternIndex).toBe(3);
    expect(a.bars.length).toBeGreaterThan(0);
  });

  it("wraps the arena index and keeps goal edges on both sides", () => {
    const layout = buildArenaLayout(ARENA_DEFS.length + 1, 0, 0.5);
    expect(layout.index).toBe(1);
    expect(layout.def.id).toBe("gridiron");
    expect(layout.edges.some((edge) => edge.goal === -1)).toBe(true);
    expect(layout.edges.some((edge) => edge.goal === 1)).toBe(true);
    expect(layout.spawns).toHaveLength(4);
  });

  it("keeps every arena variant playable", () => {
    for (let index = 0; index < ARENA_DEFS.length; index += 1) {
      const layout = buildArenaLayout(index, index % 7, index / 10);
      expect(layout.poly.length).toBeGreaterThanOrEqual(6);
      expect(layout.edges.length).toBe(layout.poly.length);
      expect(layout.spawns.every((spawn) => Number.isFinite(spawn.x) && Number.isFinite(spawn.y))).toBe(true);
    }
  });
});

describe("collision", () => {
  it("pushes a body back inside the arena walls", () => {
    const layout = buildArenaLayout(0, 0, 0.5);
    const body = { x: 0, y: -layout.B + 2, vx: 0, vy: -200 };
    const hit = collideWalls(layout, body, PR, 0.2, false);
    expect(hit).toBe(true);
    expect(body.y).toBeGreaterThan(-layout.B + 2);
    expect(body.vy).toBeGreaterThan(0);
  });

  it("resolves circle vs rotated box", () => {
    const barrier = { x: 0, y: 0, ang: Math.PI / 4, w: 120, h: 20, hh: 30, max: 60, hp: 60 };
    const body = { x: 0, y: 5, vx: 0, vy: -100 };
    const hit = circleOBB(body, 10, barrier, 0.5);
    expect(hit).toBe(true);
    expect(Math.hypot(body.x, body.y)).toBeGreaterThanOrEqual(9);
  });
});

describe("match rules", () => {
  it("starts with four fighters in a countdown, teams 0/1 alternating", () => {
    const st = makeMatch();
    expect(st.phase).toBe("countdown");
    expect(st.players).toHaveLength(4);
    expect(st.players.map((p) => p.team)).toEqual([0, 1, 0, 1]);
    expect(st.players[0]?.bot).toBe(false);
    expect(st.players[1]?.bot).toBe(true);
    expect(st.timer).toBe(st.settings.roundLen);
  });

  it("applies level handicaps to the enemy team only", () => {
    const level = arenaBattleCampaign.levels[49]?.data;
    expect(level).toBeDefined();
    if (!level) return;
    const st = makeMatch(3, 50);
    const foeHp = Math.round(fighterAt(st.picks[1] ?? 0).hp * level.enemyHp);
    expect(st.players[1]?.maxHp).toBe(foeHp);
    expect(st.players[0]?.maxHp).toBe(fighterAt(0).hp);
    expect(st.players[0]?.spdMul).toBe(1);
    expect(st.players[1]?.spdMul).toBeCloseTo(level.enemySpd);
    expect(st.baseBallMult).toBeCloseTo(level.ballMult);
  });

  it("counts down and starts play", () => {
    const st = makeMatch();
    for (let i = 0; i < 200; i += 1) stepSim(st, 1 / 60, [null, null, null, null]);
    expect(st.phase).toBe("play");
  });

  it("scores a goal and ends the round when the ball crosses the goal line", () => {
    const st = makeMatch();
    st.phase = "play";
    st.ball.x = st.arena.A + 10;
    st.ball.y = 0;
    st.ball.vx = 400;
    st.ball.vy = 0;
    stepSim(st, 1 / 60, [null, null, null, null]);
    expect(st.phase).toBe("goal");
    expect(st.score[0]).toBe(1);
    expect(st.wins[0]).toBe(1);
  });

  it("advances the round after a goal when the match is not over", () => {
    const st = makeMatch();
    st.phase = "play";
    st.settings.roundsToWin = 2;
    forceGoal(st, 0);
    expect(st.phase).toBe("goal");
    for (let i = 0; i < 300; i += 1) stepSim(st, 1 / 60, [null, null, null, null]);
    expect(st.round).toBe(2);
    expect(st.score).toEqual([0, 0]);
    expect(st.wins[0]).toBe(1);
  });

  it("declares the match winner by round wins", () => {
    const st = makeMatch();
    expect(matchWinner(st)).toBe(1);
    st.wins = [2, 0];
    expect(matchWinner(st)).toBe(0);
  });

  it("applies beam damage from the phantom skill", () => {
    const st = makeMatch();
    st.phase = "play";
    const me = st.players[0];
    const foe = st.players[1];
    expect(me).toBeDefined();
    expect(foe).toBeDefined();
    if (!me || !foe) return;
    me.aim = 0;
    me.en = 100;
    me.cdS = 0;
    foe.x = me.x + 100;
    foe.y = me.y;
    const hp = foe.hp;
    const cmd: Command = { ...NO_COMMAND, skl: true };
    stepSim(st, 1 / 60, [cmd, null, null, null]);
    expect(foe.hp).toBeLessThan(hp);
  });

  it("resets the round state on resetRound", () => {
    const st = makeMatch();
    st.phase = "play";
    st.players[0]!.hp = 1;
    st.ball.x = 123;
    forceGoal(st, 0);
    resetRound(st);
    expect(st.ball.x).toBe(0);
    expect(st.players[0]?.hp).toBe(st.players[0]?.maxHp);
    expect(st.barriers.every((barrier) => barrier.hp === barrier.max)).toBe(true);
  });
});

describe("bot AI", () => {
  it("produces bounded commands and is deterministic with the same seed", () => {
    const run = (): Array<{ mx: number; my: number; atk: boolean }> => {
      const st = makeMatch(11);
      st.phase = "play";
      const out: Array<{ mx: number; my: number; atk: boolean }> = [];
      for (let i = 0; i < 60; i += 1) {
        const cmd = botCmd(st, st.players[1]!, 1 / 60);
        expect(Math.hypot(cmd.mx, cmd.my)).toBeLessThanOrEqual(1.0001);
        out.push({ mx: cmd.mx, my: cmd.my, atk: cmd.atk });
      }
      return out;
    };
    expect(run()).toEqual(run());
  });
});

describe("campaign generator", () => {
  it("extends the legacy curve deterministically", () => {
    const a = generateCampaignLevel(101);
    const b = generateCampaignLevel(101);
    expect(a).toEqual(b);
    expect(a.endless).toBe(true);
    expect(a.arena).toBe(100 % 6);
    expect(a.ai).toBe(2);
    expect(a.roundsToWin).toBe(2);
    const later = generateCampaignLevel(400);
    expect(later.enemyHp).toBeGreaterThan(a.enemyHp);
    expect(later.roundLen).toBeLessThanOrEqual(a.roundLen);
  });

  it("rejects broken level data", () => {
    const good = generateCampaignLevel(120);
    expect(levelProblems(good)).toEqual([]);
    expect(isLevelSolvable(good)).toBe(true);
    expect(levelProblems({ ...good, arena: 99 }).length).toBeGreaterThan(0);
    expect(levelProblems({ ...good, foe: [1, 1] }).length).toBeGreaterThan(0);
    expect(levelProblems({ ...good, roundLen: 1 }).length).toBeGreaterThan(0);
  });
});

describe("small helpers", () => {
  it("formats the clock like the legacy HUD", () => {
    expect(formatClock(75)).toBe("1:15");
    expect(formatClock(0)).toBe("0:00");
    expect(formatClock(61.2)).toBe("1:02");
    const st = makeMatch();
    st.phase = "play";
    st.timer = 65;
    expect(timerText(st)).toBe("1:05");
  });

  it("keeps fighter stats ordered by index", () => {
    expect(FIGHTERS).toHaveLength(4);
    expect(fighterAt(0).id).toBe("phantom");
    expect(fighterAt(99).id).toBe("phantom");
    expect(dist({ x: 0, y: 0 }, { x: 3, y: 4 })).toBe(5);
    expect(BR).toBeLessThan(PR);
  });
});
