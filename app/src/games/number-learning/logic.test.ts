import { describe, expect, it } from "vitest";
import {
  ALL_TYPES,
  LIVES,
  NUM_WORDS,
  QUESTIONS,
  SHAPE_KINDS,
  answerText,
  buildQuestion,
  correctValue,
  countSolutions,
  distractors,
  generateEndlessLevel,
  isCorrect,
  levelProblems,
  moneyOptions,
  numOptions,
  questionProblems,
  rangeFor,
  rangeForLevel,
  rng,
  rupiah,
  shuffle,
  validateQuestion,
  wordFor,
  wordOptions,
  wrongValue,
  type NumberLevel,
} from "./logic";

describe("number-learning lesson content", () => {
  it("keeps the legacy constants", () => {
    expect(QUESTIONS).toBe(12);
    expect(LIVES).toBe(3);
    expect(SHAPE_KINDS).toEqual(["star", "circle", "triangle", "square", "heart"]);
    expect(ALL_TYPES).toHaveLength(9);
    expect(NUM_WORDS).toHaveLength(21);
    expect(NUM_WORDS[0]).toBe("nol");
    expect(NUM_WORDS[20]).toBe("dua puluh");
    expect(wordFor(12)).toBe("dua belas");
    expect(wordFor(99)).toBe("99");
  });

  it("formats Rupiah like the legacy money display", () => {
    expect(rupiah(300)).toBe("Rp300");
    expect(rupiah(1200)).toBe("Rp1.200");
    expect(rupiah(17000)).toBe("Rp17.000");
  });
});

describe("number-learning deterministic helpers", () => {
  it("is deterministic for a fixed seed", () => {
    const first = rng(12345);
    const second = rng(12345);
    expect([first(), first(), first()]).toEqual([second(), second(), second()]);
  });

  it("keeps the legacy difficulty ramps", () => {
    expect([rangeFor(0), rangeFor(4), rangeFor(8)]).toEqual([5, 10, 15]);
    expect(rangeForLevel(1, 0)).toBe(3);
    expect(rangeForLevel(1, 9)).toBe(5);
    expect(rangeForLevel(25, 9)).toBe(7);
    expect(rangeForLevel(45, 9)).toBe(10);
    expect(rangeForLevel(70, 9)).toBe(12);
    expect(rangeForLevel(100, 9)).toBe(15);
    expect(rangeForLevel(101, 9)).toBe(12);
    expect(rangeForLevel(102, 9)).toBe(13);
    expect(rangeForLevel(104, 9)).toBe(15);
    expect(rangeForLevel(105, 9)).toBe(12);
  });

  it("builds three unique distractors within range", () => {
    for (let n = 1; n <= 15; n += 1) {
      const values = distractors(n, rng(n * 31), 10);
      expect(values).toHaveLength(3);
      expect(new Set(values).size).toBe(3);
      for (const value of values) {
        expect(value).not.toBe(n);
        expect(value).toBeGreaterThanOrEqual(1);
        expect(value).toBeLessThanOrEqual(14);
      }
    }
  });

  it("places the answer exactly once in every option builder", () => {
    const numeric = numOptions(7, rng(1), 10);
    expect(numeric.options).toHaveLength(4);
    expect(new Set(numeric.options).size).toBe(4);
    expect(numeric.options[numeric.answerIndex]).toBe(7);
    expect(numeric.options.filter((value) => value === 7)).toHaveLength(1);

    const words = wordOptions(7, rng(2), 10);
    expect(words.options[words.answerIndex]).toBe("tujuh");
    expect(new Set(words.options).size).toBe(4);

    const money = moneyOptions(800, rng(3), [100, 200, 500]);
    expect(money.options).toHaveLength(4);
    expect(new Set(money.options).size).toBe(4);
    expect(money.options[money.answerIndex]).toBe(800);
  });

  it("does not mutate when shuffling", () => {
    const input = [1, 2, 3, 4];
    const output = shuffle(input, rng(9));
    expect(input).toEqual([1, 2, 3, 4]);
    expect([...output].sort()).toEqual([1, 2, 3, 4]);
  });
});

describe("number-learning question builder", () => {
  it("builds every question type with exactly one correct answer", () => {
    for (const type of ALL_TYPES) {
      const question = buildQuestion(type, 5, rng(type.length * 97), 60);
      expect(question.type, type).toBe(type);
      expect(validateQuestion(question), type).toBe(true);
      expect(questionProblems(question), type).toEqual([]);
      if (type === "write") {
        expect(question.options).toBeUndefined();
        expect(question.n).toBeGreaterThanOrEqual(1);
        expect(question.n).toBeLessThanOrEqual(99);
        continue;
      }
      const options = question.options ?? [];
      const answer = options[question.answerIndex ?? -1];
      expect(options.filter((option) => option === answer), type).toHaveLength(1);
    }
  });

  it("keeps compare sides different and answerable", () => {
    for (let seed = 0; seed < 30; seed += 1) {
      const question = buildQuestion("compare", seed % 12, rng(seed), 30);
      expect(question.left).not.toBe(question.right);
      expect(question.answerIndex).toBe((question.left ?? 0) > (question.right ?? 0) ? 0 : 1);
      expect(questionProblems(question)).toEqual([]);
    }
  });

  it("keeps money totals equal to the coin sum", () => {
    for (const levelNum of [1, 40, 90, 150]) {
      for (let qi = 0; qi < QUESTIONS; qi += 1) {
        const question = buildQuestion("money", qi, rng(levelNum * 7 + qi), levelNum);
        const total = (question.coins ?? []).reduce((sum, value) => sum + value, 0);
        expect(question.n).toBe(total);
        expect(question.options?.[question.answerIndex ?? -1]).toBe(total);
        expect(questionProblems(question)).toEqual([]);
      }
    }
  });

  it("rejects broken question data", () => {
    expect(validateQuestion(null)).toBe(false);
    expect(validateQuestion({ type: "write", prompt: "x", hint: "x", n: 0 })).toBe(false);
    expect(
      validateQuestion({
        type: "compare",
        prompt: "x",
        hint: "x",
        left: 2,
        right: 2,
        options: ["Kiri", "Kanan"],
        answerIndex: 0,
      }),
    ).toBe(false);
    expect(
      questionProblems({
        type: "count",
        prompt: "x",
        hint: "x",
        n: 3,
        options: [1, 2, 3, 4],
        answerIndex: 0,
      }),
    ).not.toEqual([]);
  });
});

describe("number-learning endless generator", () => {
  it("is deterministic and valid for 101+", () => {
    for (const levelNum of [101, 102, 103, 104, 130, 260]) {
      const first = generateEndlessLevel(levelNum);
      const second = generateEndlessLevel(levelNum);
      expect(first).toEqual(second);
      expect(first).toHaveLength(QUESTIONS);
      for (const question of first) {
        expect(validateQuestion(question)).toBe(true);
        expect(questionProblems(question)).toEqual([]);
      }
    }
  });

  it("varies the question mix between levels", () => {
    const types = new Set(generateEndlessLevel(101).map((question) => question.type));
    expect(types.size).toBeGreaterThanOrEqual(6);
  });
});

describe("number-learning answer helpers", () => {
  it("compares multiple choice by index and write by value", () => {
    const choice = buildQuestion("count", 0, rng(4), 1);
    expect(isCorrect(choice, choice.answerIndex ?? 0)).toBe(true);
    expect(isCorrect(choice, ((choice.answerIndex ?? 0) + 1) % 4)).toBe(false);
    expect(correctValue(choice)).toBe(choice.answerIndex);

    const write = buildQuestion("write", 0, rng(5), 1);
    expect(isCorrect(write, write.n ?? 0)).toBe(true);
    expect(isCorrect(write, (write.n ?? 0) + 1)).toBe(false);
    expect(correctValue(write)).toBe(write.n);

    const wrong = wrongValue(write, rng(6));
    expect(wrong).not.toBe(write.n);
    expect(wrong).toBeGreaterThanOrEqual(0);
    expect(wrong).toBeLessThanOrEqual(99);
  });

  it("describes the correct answer", () => {
    const money = buildQuestion("money", 0, rng(7), 5);
    expect(answerText(money)).toBe(rupiah(money.n ?? 0));
    const spell = buildQuestion("spell", 0, rng(8), 5);
    expect(answerText(spell)).toBe(wordFor(spell.n ?? 0));
    const compare = buildQuestion("compare", 0, rng(9), 5);
    expect(answerText(compare)).toContain(String(compare.left));
    expect(answerText(compare)).toContain(String(compare.right));
  });
});

describe("number-learning level checks", () => {
  function goodLevel(): NumberLevel {
    const random = rng(42);
    return {
      id: 1,
      items: Array.from({ length: QUESTIONS }, () => buildQuestion("count", 0, random, 1)),
    };
  }

  it("accepts a normal level and counts one solution", () => {
    const level = goodLevel();
    expect(levelProblems(level)).toEqual([]);
    expect(countSolutions(level)).toBe(1);
  });

  it("rejects short or broken levels", () => {
    const short: NumberLevel = { id: 2, items: goodLevel().items.slice(0, 11) };
    expect(levelProblems(short)).not.toEqual([]);
    expect(countSolutions(short)).toBe(0);

    const broken = goodLevel();
    const first = broken.items[0];
    if (!first) throw new Error("expected a first question");
    broken.items[0] = { ...first, type: "compare", left: 2, right: 2, options: ["Kiri", "Kanan"], answerIndex: 0 };
    expect(levelProblems(broken)).not.toEqual([]);
  });
});
