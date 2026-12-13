import { describe, expect, it } from "vitest";
import { KIND_LABEL, mulberry32, targetCount, type CountingFarmLevel } from "./logic";
import { COUNT_ADAPTER, COUNT_RACE } from "./online";

function sampleQuestions(count: number, seed: number): CountingFarmLevel[] {
  const random = mulberry32(seed);
  return Array.from({ length: count }, (_, index) => COUNT_RACE.createQuestion(index + 1, random));
}

function findQuestion(
  questions: CountingFarmLevel[],
  match: (question: CountingFarmLevel) => boolean,
): CountingFarmLevel {
  const found = questions.find(match);
  if (!found) throw new Error("no matching question generated");
  return found;
}

describe("counting-farm race", () => {
  it("judges the counted total", () => {
    const question = COUNT_RACE.createQuestion(1, () => 0.3);
    expect(question.options).toContain(question.correct);
    expect(COUNT_RACE.judge(question, question.correct)).toEqual({ correct: true, points: 100 });
    expect(COUNT_ADAPTER.choices?.(question)).toHaveLength(question.options.length);
    expect(COUNT_ADAPTER.choices?.(question)?.map((choice) => choice.value)).toEqual(
      question.options,
    );
  });

  it("scores a wrong count as zero", () => {
    const question = COUNT_RACE.createQuestion(1, () => 0.3);
    const wrong = question.options.find((option) => option !== question.correct);
    if (wrong === undefined) throw new Error("question has no wrong option");
    expect(COUNT_RACE.judge(question, wrong)).toEqual({ correct: false, points: 0 });
  });

  it("judges a targeted round by how many of that animal were counted", () => {
    const targeted = findQuestion(sampleQuestions(30, 7), (question) => question.target !== null);
    const target = targeted.target;
    if (target === null) throw new Error("question is not targeted");
    expect(targetCount(targeted)).toBe(targeted.correct);
    expect(COUNT_RACE.judge(targeted, targeted.correct)).toEqual({ correct: true, points: 100 });
    expect(COUNT_ADAPTER.prompt(targeted)).toContain(KIND_LABEL[target]);
  });

  it("reveals the correct answer for plain and targeted rounds", () => {
    const questions = sampleQuestions(30, 11);
    const plain = findQuestion(questions, (question) => question.target === null);
    expect(COUNT_RACE.reveal(plain)).toEqual({
      answer: plain.correct,
      label: `${plain.animals.length} hewan`,
    });
    const targeted = findQuestion(questions, (question) => question.target !== null);
    expect(COUNT_RACE.reveal(targeted)?.answer).toBe(targeted.correct);
  });

  it("builds the same question for the same round and random draw", () => {
    const first = COUNT_RACE.createQuestion(3, mulberry32(99));
    const second = COUNT_RACE.createQuestion(3, mulberry32(99));
    expect(second).toEqual(first);
    expect(first.options).toContain(first.correct);
  });
});
