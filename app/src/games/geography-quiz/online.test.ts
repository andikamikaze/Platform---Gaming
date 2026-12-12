import { describe, expect, it } from "vitest";
import { createSeededRandom } from "./logic";
import { CAMPAIGN_LEVELS, levelConfig } from "./levels";
import { GEO_ADAPTER, GEO_RACE } from "./online";

describe("geography-quiz race", () => {
  it("judges the right option and renders the choices", () => {
    const question = GEO_RACE.createQuestion(1, () => 0.3);
    expect(GEO_RACE.judge(question, question.answer)).toEqual({ correct: true, points: 100 });
    expect(GEO_ADAPTER.choices?.(question)).toHaveLength(question.options.length);
    expect(GEO_RACE.reveal(question)?.answer).toBe(question.answer);
    expect(GEO_ADAPTER.prompt(question)).toBe(question.prompt);
  });

  it("rejects a wrong option and a near-miss answer", () => {
    const question = GEO_RACE.createQuestion(1, () => 0.3);
    const wrong = question.options.find((option) => option !== question.answer);
    if (wrong === undefined) throw new Error("question has no wrong option");
    expect(GEO_RACE.judge(question, wrong)).toEqual({ correct: false, points: 0 });
    expect(GEO_RACE.judge(question, `${question.answer} `)).toEqual({ correct: false, points: 0 });
  });

  it("reveals the answer with its explanation and adapter labels", () => {
    const question = GEO_RACE.createQuestion(1, () => 0.3);
    expect(GEO_RACE.reveal(question)).toEqual({ answer: question.answer, label: question.explain });
    expect(GEO_ADAPTER.meta?.(question)).toBe(question.hint);
    expect(GEO_ADAPTER.correctLabel(question)).toBe(question.answer);
    expect(GEO_ADAPTER.choices?.(question)?.map((choice) => choice.value)).toEqual(question.options);
  });

  it("deals the same question for the same seed and wraps long rounds", () => {
    const seeded = GEO_RACE.createQuestion(1, createSeededRandom(7));
    expect(GEO_RACE.createQuestion(1, createSeededRandom(7))).toEqual(seeded);

    const fixed = GEO_RACE.createQuestion(1, () => 0.3);
    const level = levelConfig(1 + Math.floor(0.3 * CAMPAIGN_LEVELS));
    expect(GEO_RACE.createQuestion(level.questions.length + 1, () => 0.3)).toEqual(fixed);
  });
});
