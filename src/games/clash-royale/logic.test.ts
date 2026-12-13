import { describe, expect, it } from "vitest";
import {
  CARDS,
  H,
  MAX_ELIXIR,
  OVERTIME_TIME,
  RIVER_Y,
  TICK,
  W,
  canDeploy,
  damageTower,
  deployCard,
  enforceObjective,
  generateEndlessLevel,
  isLevelSolvable,
  levelProblems,
  mulberry32,
  newMatch,
  step,
  type MatchState,
} from "./logic";
import { levelConfig } from "./levels";

function makeMatch(levelIndex = 1, seed = 7): MatchState {
  return newMatch(levelIndex, levelConfig(levelIndex), mulberry32(seed));
}

describe("match setup", () => {
  it("starts with legacy towers, a full hand and level resources", () => {
    const st = makeMatch();
    expect(st.towers).toHaveLength(6);
    expect(st.towers.filter((tower) => tower.side === "player")).toHaveLength(3);
    expect(st.towers.filter((tower) => tower.side === "enemy")).toHaveLength(3);
    expect(st.hand).toHaveLength(4);
    expect(st.botHand).toHaveLength(4);
    expect(st.deckQueue).toHaveLength(4);
    expect(st.next).toBeTruthy();
    expect(st.elixir).toBe(6);
    expect(st.botElixir).toBe(3);
    expect(st.timeLeft).toBe(180);
    expect(st.crowns).toEqual({ player: 0, enemy: 0 });
    expect(st.phase).toBe("play");
  });

  it("keeps the enemy king inactive until a tower falls", () => {
    const st = makeMatch();
    const enemyKing = st.towers.find((tower) => tower.side === "enemy" && tower.kind === "king");
    expect(enemyKing?.active).toBe(false);
  });
});

describe("deployment rules", () => {
  it("spends elixir and cycles the hand from the deck queue", () => {
    const st = makeMatch();
    st.elixir = MAX_ELIXIR;
    const cardId = st.hand[0];
    expect(cardId).toBeDefined();
    if (!cardId) return;
    const cost = CARDS[cardId]?.cost ?? 0;
    const queued = st.deckQueue[0];
    expect(deployCard(st, "player", cardId, W / 2, H - 300)).toBe(true);
    expect(st.elixir).toBe(MAX_ELIXIR - cost);
    expect(st.hand[0]).toBe(queued);
  });

  it("respects deployment sides but lets spells go anywhere", () => {
    const st = makeMatch();
    st.elixir = MAX_ELIXIR;
    st.botElixir = MAX_ELIXIR;
    expect(canDeploy(st, "player", "knight", W / 2, RIVER_Y - 100)).toBe(false);
    expect(canDeploy(st, "player", "knight", W / 2, RIVER_Y + 100)).toBe(true);
    expect(canDeploy(st, "enemy", "knight", W / 2, RIVER_Y + 100)).toBe(false);
    expect(canDeploy(st, "enemy", "knight", W / 2, RIVER_Y - 100)).toBe(true);
    expect(canDeploy(st, "player", "fireball", W / 2, RIVER_Y - 100)).toBe(true);
    st.elixir = 0;
    expect(canDeploy(st, "player", "knight", W / 2, RIVER_Y + 100)).toBe(false);
  });

  it("allows forward placement once the enemy princess on that lane is dead", () => {
    const st = makeMatch();
    st.elixir = MAX_ELIXIR;
    const laneTower = st.towers.find(
      (tower) => tower.side === "enemy" && tower.kind === "princess" && tower.x < W / 2,
    );
    expect(laneTower).toBeDefined();
    if (!laneTower) return;
    expect(canDeploy(st, "player", "knight", W * 0.25, RIVER_Y - 30)).toBe(false);
    damageTower(st, laneTower, laneTower.maxHp + 1);
    expect(canDeploy(st, "player", "knight", W * 0.25, RIVER_Y - 30)).toBe(true);
  });
});

describe("towers and crowns", () => {
  it("awards a crown, activates the king and ends the match on king death", () => {
    const st = makeMatch();
    const princess = st.towers.find((tower) => tower.side === "enemy" && tower.kind === "princess");
    const king = st.towers.find((tower) => tower.side === "enemy" && tower.kind === "king");
    expect(princess).toBeDefined();
    expect(king).toBeDefined();
    if (!princess || !king) return;
    damageTower(st, princess, princess.maxHp + 1);
    expect(st.crowns.player).toBe(1);
    expect(king.active).toBe(true);
    damageTower(st, king, king.maxHp + 1);
    expect(st.phase).toBe("over");
    expect(st.winner).toBe("player");
    expect(st.reason).toBe("King tower destroyed");
  });
});

describe("clock, elixir and overtime", () => {
  it("regenerates elixir and counts down the clock", () => {
    const st = makeMatch();
    const elixir = st.elixir;
    const time = st.timeLeft;
    for (let i = 0; i < 168; i += 1) step(st, TICK); // 2.8 s
    expect(st.elixir).toBeGreaterThan(elixir);
    expect(st.timeLeft).toBeLessThan(time);
    expect(st.elixir).toBeLessThanOrEqual(MAX_ELIXIR);
  });

  it("ends on crowns when the clock runs out with a lead", () => {
    const st = makeMatch();
    st.crowns.player = 1;
    st.timeLeft = 0.01;
    step(st, TICK);
    expect(st.phase).toBe("over");
    expect(st.winner).toBe("player");
    expect(st.reason).toBe("Time over");
  });

  it("enters overtime when tied, then resolves the tiebreaker", () => {
    const st = makeMatch();
    st.timeLeft = 0.01;
    step(st, TICK);
    expect(st.overtime).toBe(true);
    expect(st.phase).toBe("overtime");
    expect(st.timeLeft).toBeGreaterThan(OVERTIME_TIME - 1);
    st.timeLeft = 0.01;
    step(st, TICK);
    expect(st.phase).toBe("over");
    // Level 1 enemy towers are weaker than the player's, so the player wins.
    expect(st.winner).toBe("player");
    expect(st.reason).toBe("Tiebreaker");
  });

  it("freezes the clock when the freeze cheat is on", () => {
    const st = makeMatch();
    st.frozen = true;
    const time = st.timeLeft;
    for (let i = 0; i < 60; i += 1) step(st, TICK);
    expect(st.timeLeft).toBe(time);
  });
});

describe("objective enforcement", () => {
  it("turns a 1-crown win into a loss on a 2+ crown level", () => {
    const base = levelConfig(25);
    const st = newMatch(25, base, mulberry32(5));
    expect(base.objective.target).toBe(2);
    st.phase = "over";
    st.winner = "player";
    st.reason = "Time over";
    st.crowns.player = 1;
    st.crowns.enemy = 0;
    enforceObjective(st);
    expect(st.winner).toBe("enemy");
    expect(st.reason).toContain("Objective failed");
  });

  it("keeps a king-destroy win on a 2+ crown level", () => {
    const st = newMatch(25, levelConfig(25), mulberry32(5));
    st.phase = "over";
    st.winner = "player";
    st.reason = "King tower destroyed";
    st.crowns.player = 1;
    enforceObjective(st);
    expect(st.winner).toBe("player");
  });
});

describe("bot and full simulation", () => {
  it("runs a minute without NaN and the bot cycles its hand", () => {
    const st = makeMatch(20, 11);
    const initialBotHand = st.botHand.slice();
    for (let i = 0; i < 3600; i += 1) step(st, TICK);
    for (const unit of st.units) {
      expect(Number.isFinite(unit.x)).toBe(true);
      expect(Number.isFinite(unit.y)).toBe(true);
      expect(Number.isFinite(unit.hp)).toBe(true);
    }
    for (const tower of st.towers) {
      expect(Number.isFinite(tower.hp)).toBe(true);
    }
    expect(st.botHand).not.toEqual(initialBotHand);
    expect(st.elixir).toBeGreaterThanOrEqual(0);
    expect(st.elixir).toBeLessThanOrEqual(MAX_ELIXIR);
  });

  it("is deterministic for the same seed", () => {
    const run = (): unknown => {
      const st = makeMatch(30, 99);
      for (let i = 0; i < 600; i += 1) step(st, TICK);
      return {
        elixir: st.elixir,
        botElixir: st.botElixir,
        crowns: st.crowns,
        hand: st.hand,
        units: st.units.map((unit) => [unit.card, Math.round(unit.x), Math.round(unit.y)]),
      };
    };
    expect(run()).toEqual(run());
  });

  it("lets the bot punish a passive player", () => {
    const st = makeMatch(1, 3);
    for (let i = 0; i < 60 * 320 && st.phase !== "over"; i += 1) step(st, TICK);
    expect(st.phase).toBe("over");
    expect(st.winner).toBe("enemy");
  });
});

describe("endless generator", () => {
  it("is deterministic, valid and scales with the level number", () => {
    const a = generateEndlessLevel(101);
    const b = generateEndlessLevel(101);
    expect(a).toEqual(b);
    expect(a.endless).toBe(true);
    expect(a.id).toBe(101);
    expect(levelProblems(a)).toEqual([]);
    expect(isLevelSolvable(a)).toBe(true);
    const later = generateEndlessLevel(400);
    expect(later.towers.enemyKingHp).toBeGreaterThan(a.towers.enemyKingHp);
    expect(later.reward).toBeGreaterThan(a.reward);
    expect(levelProblems(later)).toEqual([]);
  });

  it("rejects broken level data", () => {
    const good = generateEndlessLevel(120);
    expect(levelProblems(good)).toEqual([]);
    expect(levelProblems({ ...good, time: 1 }).length).toBeGreaterThan(0);
    expect(levelProblems({ ...good, bot: { ...good.bot, deck: ["knight"] } }).length).toBeGreaterThan(0);
    expect(
      levelProblems({ ...good, towers: { ...good.towers, enemyKingHp: 0 } }).length,
    ).toBeGreaterThan(0);
    expect(levelProblems({ ...good, objective: { type: "crowns", target: 9, text: "x" } }).length).toBeGreaterThan(0);
  });
});
