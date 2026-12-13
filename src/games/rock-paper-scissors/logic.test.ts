import { describe, expect, it } from "vitest";
import {
  type AiContext,
  type AiPattern,
  BEATS,
  COUNTER,
  MOVES,
  aiMoveFromPattern,
  isMove,
  judge,
  patternProblem,
  pickWeighted,
  simulatePerfectMatch,
} from "./logic";
import { CAMPAIGN_LEVELS, generateEndlessLevel, rpsCampaign } from "./levels";

function context(overrides: Partial<AiContext> = {}): AiContext {
  return {
    levelNum: 7,
    round: 3,
    youWins: 2,
    foeWins: 1,
    lastPlayer: "rock",
    playerCounts: { rock: 2, paper: 1, scissors: 0 },
    ...overrides,
  };
}

describe("rock-paper-scissors rules", () => {
  it("judges every throw pair", () => {
    for (const a of MOVES) {
      expect(judge(a, a)).toBe(0);
      for (const b of MOVES) {
        if (a === b) continue;
        expect(judge(a, b)).toBe(BEATS[a] === b ? 1 : -1);
        expect(judge(b, a)).toBe(-judge(a, b));
      }
    }
  });

  it("knows the counter and loser tables", () => {
    for (const move of MOVES) {
      expect(judge(COUNTER[move], move)).toBe(1);
      expect(judge(BEATS[move], move)).toBe(-1);
    }
  });

  it("validates move names", () => {
    for (const move of MOVES) expect(isMove(move)).toBe(true);
    expect(isMove("lizard")).toBe(false);
    expect(isMove(undefined)).toBe(false);
  });

  it("picks weighted moves from the seeded stream", () => {
    let state = 12345;
    const rng = (): number => {
      state = (state * 1664525 + 1013904223) >>> 0;
      return state / 4294967296;
    };
    const seen = new Set<string>();
    for (let i = 0; i < 200; i += 1) seen.add(pickWeighted(rng, { rock: 1, paper: 0, scissors: 0 }));
    expect([...seen]).toEqual(["rock"]);
  });
});

describe("machine patterns", () => {
  it("matches the legacy AI fixtures", () => {
    const cases: ReadonlyArray<readonly [AiPattern, AiContext, string]> = [
      [
        { type: "react", mode: "counter-last" },
        context({ levelNum: 7, round: 3, youWins: 2, foeWins: 1, lastPlayer: "rock" }),
        "paper",
      ],
      [
        { type: "react", mode: "copy-last" },
        context({ levelNum: 7, round: 1, youWins: 0, foeWins: 0, lastPlayer: "scissors" }),
        "scissors",
      ],
      [
        { type: "react", mode: "lose-last" },
        context({ levelNum: 7, round: 2, youWins: 1, foeWins: 0, lastPlayer: "paper" }),
        "rock",
      ],
      [
        { type: "adaptive" },
        context({
          levelNum: 12,
          round: 4,
          youWins: 2,
          foeWins: 2,
          lastPlayer: "paper",
          playerCounts: { rock: 3, paper: 1, scissors: 0 },
        }),
        "paper",
      ],
      [
        { type: "mixed", modes: [{ type: "sequence", moves: ["rock", "paper", "scissors"] }, { type: "react", mode: "counter-last" }] },
        context({
          levelNum: 20,
          round: 4,
          youWins: 1,
          foeWins: 2,
          lastPlayer: "rock",
          playerCounts: { rock: 2, paper: 1, scissors: 1 },
        }),
        "paper",
      ],
      [
        { type: "weighted", rock: 6, paper: 2, scissors: 2 },
        context({ levelNum: 13, round: 0, youWins: 0, foeWins: 0, lastPlayer: null }),
        "rock",
      ],
      [
        { type: "favorite", move: "paper", weight: 0.75 },
        context({ levelNum: 3, round: 2, youWins: 1, foeWins: 1, lastPlayer: "rock" }),
        "paper",
      ],
    ];
    for (const [pattern, ctx, expected] of cases) {
      expect(aiMoveFromPattern(pattern, ctx), `${pattern.type}@${ctx.levelNum}:${ctx.round}`).toBe(expected);
    }
  });

  it("is deterministic for the same match context", () => {
    const patterns: AiPattern[] = [
      { type: "random" },
      { type: "adaptive" },
      { type: "mixed", modes: [{ type: "weighted", rock: 2, paper: 5, scissors: 1 }, { type: "react", mode: "counter-last" }] },
      { type: "sequence", moves: ["paper", "rock", "scissors"] },
    ];
    for (const pattern of patterns) {
      for (const round of [0, 1, 5, 40]) {
        const ctx = context({ round });
        expect(aiMoveFromPattern(pattern, ctx)).toBe(aiMoveFromPattern(pattern, ctx));
      }
    }
  });

  it("always returns a legal throw", () => {
    const patterns: AiPattern[] = [
      { type: "random" },
      { type: "sequence", moves: ["rock", "paper"] },
      { type: "favorite", move: "scissors", weight: 0.2 },
      { type: "weighted", rock: 0, paper: 0, scissors: 9 },
      { type: "react", mode: "counter-favorite" },
      { type: "adaptive" },
      { type: "mixed", modes: [{ type: "adaptive" }, { type: "random" }] },
    ];
    for (const pattern of patterns) {
      for (const lastPlayer of [null, ...MOVES] as const) {
        expect(isMove(aiMoveFromPattern(pattern, context({ lastPlayer })))).toBe(true);
      }
    }
  });

  it("counters the player's most used throw when adaptive", () => {
    const ai = aiMoveFromPattern(
      { type: "adaptive" },
      context({ playerCounts: { rock: 0, paper: 5, scissors: 1 } }),
    );
    expect(ai).toBe(COUNTER.paper);
  });

  it("rejects malformed level patterns", () => {
    expect(patternProblem({ type: "random" })).toBeNull();
    expect(patternProblem({ type: "sequence", moves: ["rock"] })).toBeNull();
    expect(patternProblem({ type: "sequence", moves: [] })).not.toBeNull();
    expect(patternProblem({ type: "sequence", moves: ["laser"] })).not.toBeNull();
    expect(patternProblem({ type: "favorite", move: "rock", weight: 2 })).not.toBeNull();
    expect(patternProblem({ type: "weighted", rock: 0, paper: 0, scissors: 0 })).not.toBeNull();
    expect(patternProblem({ type: "react", mode: "psychic" })).not.toBeNull();
    expect(patternProblem({ type: "mixed", modes: [] })).not.toBeNull();
    expect(patternProblem({ type: "mixed", modes: [{ type: "nope" }] })).not.toBeNull();
    expect(patternProblem(null)).not.toBeNull();
  });
});

describe("endless generator", () => {
  it("matches the legacy generator output", () => {
    expect(generateEndlessLevel(101)).toEqual({
      name: "Endless 1",
      target: 7,
      pattern: {
        type: "mixed",
        modes: [
          { type: "react", mode: "counter-last" },
          { type: "random" },
          { type: "sequence", moves: ["scissors", "paper", "scissors", "scissors", "paper", "rock"] },
        ],
      },
      endless: true,
    });
    expect(generateEndlessLevel(102)).toEqual({
      name: "Endless 2",
      target: 7,
      pattern: {
        type: "mixed",
        modes: [
          { type: "react", mode: "copy-last" },
          { type: "weighted", rock: 4, paper: 7, scissors: 6 },
          { type: "adaptive" },
          { type: "react", mode: "copy-last" },
        ],
      },
      endless: true,
    });
    expect(generateEndlessLevel(150)).toEqual({
      name: "Endless 50",
      target: 12,
      pattern: {
        type: "mixed",
        modes: [
          { type: "react", mode: "copy-last" },
          { type: "weighted", rock: 7, paper: 6, scissors: 3 },
          { type: "adaptive" },
          { type: "react", mode: "copy-last" },
        ],
      },
      endless: true,
    });
    expect(generateEndlessLevel(500)).toEqual({
      name: "Endless 400",
      target: 12,
      pattern: {
        type: "mixed",
        modes: [
          { type: "weighted", rock: 6, paper: 4, scissors: 7 },
          { type: "adaptive" },
        ],
      },
      endless: true,
    });
  });

  it("never generates levels below 101", () => {
    expect(generateEndlessLevel(1).name).toBe("Endless 1");
    expect(generateEndlessLevel(100).name).toBe("Endless 1");
    expect(generateEndlessLevel(101).name).toBe("Endless 1");
  });

  it("keeps the static campaign at 100 levels before the generator", () => {
    expect(rpsCampaign.levels).toHaveLength(CAMPAIGN_LEVELS);
    expect(rpsCampaign.levels[99]?.data.name).toBe("The Machine Mind");
    expect(rpsCampaign.generate(101).data.name).toBe("Endless 1");
  });

  it("proves every static level winnable by a perfect reader", () => {
    for (const level of rpsCampaign.levels) {
      expect(simulatePerfectMatch(level.data, level.index), level.id).toBe(true);
    }
  });
});
