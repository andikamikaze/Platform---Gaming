import { describe, expect, it } from "vitest";
import {
  ALPHABET,
  LETTER_NAMES,
  STROKES,
  TYPES_ALL,
  type AlphabetLevel,
  WORDS,
  WORDS_BY_LETTER,
  buildQuestionForLevel,
  coverageRatio,
  isValidLevel,
  levelProblems,
  makeQuestion,
  markCovered,
  rng,
  samplePath,
  strokeSamples,
} from "./logic";

describe("alphabet-learning lesson content", () => {
  it("keeps the 26 letters, their names and a word for every letter", () => {
    expect(ALPHABET).toHaveLength(26);
    expect(LETTER_NAMES).toHaveLength(26);
    expect(ALPHABET[0]).toEqual({ ch: "A", lower: "a", name: "ay" });
    for (const letter of ALPHABET) {
      expect(WORDS_BY_LETTER[letter.ch]?.length ?? 0, letter.ch).toBeGreaterThan(0);
    }
    expect(WORDS.length).toBeGreaterThanOrEqual(26);
  });

  it("keeps stroke paths for every capital letter", () => {
    for (const letter of ALPHABET) {
      expect(STROKES[letter.ch]?.length ?? 0, letter.ch).toBeGreaterThan(0);
      expect(strokeSamples(letter.ch).length, letter.ch).toBeGreaterThan(0);
    }
  });
});

describe("alphabet-learning question builder", () => {
  it("is deterministic for a fixed seed", () => {
    const first = rng(12345);
    const second = rng(12345);
    expect([first(), first(), first()]).toEqual([second(), second(), second()]);
  });

  it("builds every question type for every letter with one correct answer", () => {
    for (const type of TYPES_ALL) {
      for (let target = 0; target < 26; target += 1) {
        const question = makeQuestion(rng(target * 97 + type.length), type, target);
        expect(question.type, type).toBe(type);
        if (type === "write") {
          expect(question.options, `write ${question.target}`).toEqual([]);
          expect(question.answerIndex).toBe(-1);
          continue;
        }
        expect(question.options, `${type} ${question.target}`).toHaveLength(4);
        expect(new Set(question.options).size, `${type} ${question.target}`).toBe(4);
        const answer = question.options[question.answerIndex];
        expect(answer, `${type} ${question.target}`).toBeDefined();
        expect(question.options.filter((option) => option === answer)).toHaveLength(1);
      }
    }
  });

  it("clamps next, before and missing-letter targets so they stay answerable", () => {
    expect(makeQuestion(rng(1), "next", 0).display).toBe("A ?");
    expect(makeQuestion(rng(2), "prev", 25).display).toBe("? Z");
    expect(makeQuestion(rng(3), "gap", 0).display).toBe("A _ C");
    expect(makeQuestion(rng(4), "gap", 25).display).toBe("X _ Z");
  });

  it("keeps the semantic answer of each question type", () => {
    const match = makeQuestion(rng(10), "match", 4);
    expect(match.options[match.answerIndex]).toBe("E");
    const small = makeQuestion(rng(11), "case", 4);
    expect(small.options[small.answerIndex]).toBe("e");
    const word = makeQuestion(rng(12), "word", 4);
    expect(word.options[word.answerIndex]).toBe("E");
    const wordpick = makeQuestion(rng(13), "wordpick", 4);
    expect(wordpick.options[wordpick.answerIndex]?.startsWith("E")).toBe(true);
    const vowel = makeQuestion(rng(14), "vowel", 0);
    const classLetters = vowel.kind === "vowel" ? "AEIOU" : "BCDFGHJKLMNPQRSTVWXYZ";
    expect(classLetters.includes(vowel.options[vowel.answerIndex] ?? "")).toBe(true);
  });

  it("cycles level items when building questions", () => {
    const level: AlphabetLevel = {
      name: "Cycle",
      target: 2,
      items: [
        { t: "match", c: "A" },
        { t: "case", c: "B" },
      ],
    };
    expect(buildQuestionForLevel(level, 0, rng(1)).target).toBe("A");
    expect(buildQuestionForLevel(level, 1, rng(1)).target).toBe("B");
    expect(buildQuestionForLevel(level, 2, rng(1)).target).toBe("A");
    expect(buildQuestionForLevel(level, -1, rng(1)).target).toBe("B");
  });
});

describe("alphabet-learning level checks", () => {
  it("accepts a normal lesson level", () => {
    const level: AlphabetLevel = {
      name: "Good",
      target: 1,
      items: [{ t: "match", c: "A" }],
    };
    expect(levelProblems(level)).toEqual([]);
    expect(isValidLevel(level)).toBe(true);
  });

  it("rejects broken level data", () => {
    expect(isValidLevel({ name: "", target: 0, items: [] })).toBe(false);
    expect(isValidLevel({ name: "Bad target", target: 5, items: [{ t: "match", c: "A" }] })).toBe(false);
    expect(isValidLevel({ name: "Bad letter", target: 1, items: [{ t: "match", c: "1" }] })).toBe(false);
    expect(isValidLevel({ name: "Next A", target: 1, items: [{ t: "next", c: "A" }] })).toBe(false);
    expect(isValidLevel({ name: "Prev Z", target: 1, items: [{ t: "prev", c: "Z" }] })).toBe(false);
    expect(isValidLevel({ name: "Gap A", target: 1, items: [{ t: "gap", c: "A" }] })).toBe(false);
  });
});

describe("alphabet-learning tracing", () => {
  it("samples straight lines and curves", () => {
    const line = samplePath("M0 0 L10 0", 2);
    expect(line[0]).toEqual({ x: 0, y: 0 });
    expect(line[line.length - 1]?.x).toBeCloseTo(10);
    expect(line[line.length - 1]?.y).toBeCloseTo(0);

    const curve = samplePath("M0 0 Q5 10 10 0", 2);
    expect(curve.length).toBeGreaterThan(2);
    expect(curve[curve.length - 1]?.x).toBeCloseTo(10);
    expect(curve[curve.length - 1]?.y).toBeCloseTo(0);
    expect(Math.max(...curve.map((point) => point.y))).toBeGreaterThan(2);
  });

  it("tracks coverage of traced samples", () => {
    const samples = [
      { x: 0, y: 0 },
      { x: 10, y: 0 },
    ];
    const covered = [false, false];
    expect(markCovered(samples, covered, { x: 0, y: 0 }, 2)).toBe(1);
    expect(coverageRatio(covered)).toBe(0.5);
    expect(markCovered(samples, covered, { x: 10, y: 0 }, 2)).toBe(1);
    expect(coverageRatio(covered)).toBe(1);
    expect(coverageRatio([])).toBe(0);
  });
});
