import { describe, expect, it } from "vitest";
import {
  CHARS,
  MAX_MISS,
  MAX_SKIP,
  type Question,
  QUESTIONS,
  TARGET,
  applyAction,
  bestQuestion,
  botAction,
  candidatesFor,
  characterAt,
  createInitialState,
  createSeededRandom,
  eliminatedBoard,
  isCharacterId,
  playerName,
  questionById,
  viewerSeat,
  type WhoIsItState,
} from "./logic";
import { levelConfig } from "./levels";

const rng = createSeededRandom(123456);

function withTurn(state: WhoIsItState, turn: 0 | 1): WhoIsItState {
  return { ...state, turn };
}

function campaignStart(levelNum = 1): WhoIsItState {
  return applyAction(
    createInitialState(),
    { type: "start", campaign: true, levelNum, levelCase: levelConfig(levelNum) },
    0,
    rng,
  );
}

function quickStart(vsBot: boolean): WhoIsItState {
  return applyAction(createInitialState(), { type: "start", vsBot }, 0, rng);
}

function question(id: string): Question {
  const found = questionById(id);
  if (!found) throw new Error(`Missing question ${id}`);
  return found;
}

describe("who-is-it roster", () => {
  it("keeps the 24 legacy characters with unique ids and names", () => {
    expect(CHARS).toHaveLength(24);
    expect(new Set(CHARS.map((character) => character.id)).size).toBe(24);
    expect(new Set(CHARS.map((character) => character.name)).size).toBe(24);
    for (const character of CHARS) expect(isCharacterId(character.id)).toBe(true);
  });

  it("keeps every question useful (it always splits the roster)", () => {
    expect(QUESTIONS).toHaveLength(19);
    for (const entry of QUESTIONS) {
      const yes = CHARS.filter((character) => entry.test(character)).length;
      expect(yes, entry.id).toBeGreaterThan(0);
      expect(yes, entry.id).toBeLessThan(CHARS.length);
    }
  });
});

describe("who-is-it match flow", () => {
  it("starts a bot match with distinct secrets and the bot auto-flip on", () => {
    const state = quickStart(true);
    expect(state.phase).toBe("playing");
    expect(state.round).toBe(1);
    expect(state.secrets[0]).not.toBe(state.secrets[1]);
    expect(state.settings.autoFlip).toEqual([false, true]);
  });

  it("starts a local 2P match without auto-flip", () => {
    const state = quickStart(false);
    expect(state.vsBot).toBe(false);
    expect(state.settings.autoFlip).toEqual([false, false]);
    expect(playerName(0, false)).toBe("Player 1");
    expect(playerName(1, false)).toBe("Player 2");
    expect(viewerSeat(withTurn(state, 1))).toBe(1);
  });

  it("answers a question honestly and passes the turn", () => {
    const state = withTurn(quickStart(true), 0);
    const asked = question("glasses");
    const next = applyAction(state, { type: "ask", qid: asked.id }, 0, rng);
    const entry = next.log[next.log.length - 1];
    expect(entry?.t).toBe("qa");
    if (entry && entry.t === "qa") {
      expect(entry.ans).toBe(asked.test(characterAt(next.secrets[1])));
    }
    expect(next.turn).toBe(1);
    expect(next.actions[0]).toBe(1);
  });

  it("auto-flips the board when the rule is on", () => {
    const state = withTurn(quickStart(true), 0);
    const toggled = applyAction(state, { type: "rule", key: "autoFlip", value: true }, 0, rng);
    expect(toggled.settings.autoFlip[0]).toBe(true);
    const asked = applyAction(toggled, { type: "ask", qid: "glasses" }, 0, rng);
    expect(asked.flipped[0]).toEqual(eliminatedBoard(asked, 0));
  });

  it("wins a quick-match round with a correct guess", () => {
    const state = withTurn(quickStart(true), 0);
    const next = applyAction(state, { type: "guess", card: state.secrets[1] }, 0, rng);
    expect(next.scores[0]).toBe(1);
    expect(next.phase).toBe("roundEnd");
    expect(next.roundResult).toEqual({ winner: 0, reason: "guess" });
  });

  it("ends a campaign case as a match win on a correct guess", () => {
    const state = withTurn(campaignStart(1), 0);
    const next = applyAction(state, { type: "guess", card: state.secrets[1] }, 0, rng);
    expect(next.scores[0]).toBe(TARGET);
    expect(next.phase).toBe("matchEnd");
    expect(next.matchWinner).toBe(0);
  });

  it(`loses the round after ${MAX_MISS} wrong guesses`, () => {
    let state = withTurn(campaignStart(1), 0);
    for (const card of [1, 2, 3]) {
      state = withTurn(state, 0);
      state = applyAction(state, { type: "guess", card }, 0, rng);
    }
    expect(state.phase).toBe("roundEnd");
    expect(state.roundResult).toEqual({ winner: 1, reason: "misses" });
    expect(state.wrong[0]).toHaveLength(MAX_MISS);
  });

  it(`loses the round after ${MAX_SKIP} skipped turns`, () => {
    let state = withTurn(campaignStart(1), 0);
    for (let index = 0; index < MAX_SKIP; index += 1) {
      state = withTurn(state, 0);
      state = applyAction(state, { type: "timeout" }, 0, rng);
    }
    expect(state.phase).toBe("roundEnd");
    expect(state.roundResult).toEqual({ winner: 1, reason: "timeout" });
  });

  it("advances to the next round and retries a failed campaign case", () => {
    const quick = withTurn(quickStart(true), 0);
    const roundEnd = applyAction(quick, { type: "guess", card: quick.secrets[1] }, 0, rng);
    const nextRound = applyAction(roundEnd, { type: "next" }, 0, rng);
    expect(nextRound.phase).toBe("playing");
    expect(nextRound.round).toBe(2);
    expect(nextRound.scores[0]).toBe(1);

    const campaign = withTurn(campaignStart(1), 0);
    const failed = applyAction(campaign, { type: "timeout" }, 0, rng);
    const retried = applyAction(failed, { type: "next" }, 0, rng);
    expect(retried.phase).toBe("playing");
    expect(retried.levelNum).toBe(1);
    expect(retried.round).toBe(1);
    expect(retried.scores).toEqual([0, 0]);
  });

    it("moves to the next campaign case after a win", () => {
    const campaign = withTurn(campaignStart(1), 0);
    const won = applyAction(campaign, { type: "guess", card: campaign.secrets[1] }, 0, rng);
    const next = applyAction(won, { type: "rematch", levelCase: levelConfig(2) }, 0, rng);
    expect(next.phase).toBe("playing");
    expect(next.levelNum).toBe(2);
    expect(next.secrets).toEqual([levelConfig(2).p0, levelConfig(2).p1]);
  });

  it("ignores illegal actions by returning the same state", () => {
    const state = createInitialState();
    expect(applyAction(state, { type: "ask", qid: "glasses" }, 0)).toBe(state);
    const playing = withTurn(quickStart(true), 0);
    expect(applyAction(playing, { type: "ask", qid: "glasses" }, 1)).toBe(playing);
    expect(applyAction(playing, { type: "guess", card: 99 }, 0)).toBe(playing);
  });
});

describe("who-is-it deduction helpers", () => {
  it("filters candidates from answers and wrong guesses", () => {
    const state = withTurn(quickStart(true), 0);
    const asked = applyAction(state, { type: "ask", qid: "glasses" }, 0, rng);
    const answer = asked.log[0];
    const candidates = candidatesFor(asked, 0);
    expect(candidates.length).toBeGreaterThan(0);
    if (answer && answer.t === "qa") {
      expect(candidates.every((character) => character.glasses === answer.ans)).toBe(true);
    }

    const wrongCard = candidates.find((character) => character.id !== asked.secrets[1])?.id ?? 1;
    const guessed = applyAction(withTurn(asked, 0), { type: "guess", card: wrongCard }, 0, rng);
    expect(candidatesFor(guessed, 0).some((character) => character.id === wrongCard)).toBe(false);
  });

  it("flips down exactly the eliminated faces", () => {
    const state = withTurn(quickStart(true), 0);
    const asked = applyAction(state, { type: "ask", qid: "hat" }, 0, rng);
    const board = eliminatedBoard(asked, 0);
    const keep = new Set(candidatesFor(asked, 0).map((character) => character.id));
    board.forEach((down, index) => expect(down).toBe(!keep.has(index)));
  });

  it("hints a question that still splits the candidates", () => {
    const state = withTurn(quickStart(true), 0);
    const hint = bestQuestion(state, 0);
    expect(hint).not.toBeNull();
    if (hint) {
      const yes = CHARS.filter((character) => hint.test(character)).length;
      expect(yes).toBeGreaterThan(0);
      expect(yes).toBeLessThan(CHARS.length);
    }
  });

  it("makes the bot guess when only one candidate remains", () => {
    const state = withTurn(campaignStart(1), 1);
    const narrowed: WhoIsItState = {
      ...state,
      log: [
        { t: "qa", a: 1, q: "bald", ans: true },
        { t: "qa", a: 1, q: "glasses", ans: true },
      ],
    };
    expect(botAction(narrowed, rng)).toEqual({ type: "guess", card: 16 });
  });

  it("makes the bot ask a useful question otherwise", () => {
    const state = withTurn(quickStart(true), 1);
    const action = botAction(state, rng);
    expect(action).not.toBeNull();
    if (action?.type === "ask") {
      expect(questionById(action.qid)).toBeDefined();
    } else {
      expect(action?.type).toBe("guess");
    }
  });
});
