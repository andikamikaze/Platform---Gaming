import { describe, expect, it } from "vitest";
import { AlphabetLearningSession } from "./session";

describe("alphabet-learning session", () => {
  it("starts at level 1 with a playable question", () => {
    const session = new AlphabetLearningSession();
    session.start(1);
    expect(session.levelIndex).toBe(1);
    expect(session.target).toBe(8);
    expect(session.phase).toBe("playing");
    expect(session.question.options).toHaveLength(4);
  });

  it("counts correct answers and advances after a short reveal", () => {
    const session = new AlphabetLearningSession();
    session.start(1);
    const first = session.question;
    const outcome = session.answer(first.answerIndex);
    expect(outcome.correct).toBe(true);
    expect(session.correct).toBe(1);
    expect(session.phase).toBe("reveal");
    expect(session.tick(200)).toBe(false);
    expect(session.tick(600)).toBe(true);
    expect(session.phase).toBe("playing");
    expect(session.seq).toBe(2);
  });

  it("lets wrong answers retry and counts slips", () => {
    const session = new AlphabetLearningSession();
    session.start(1);
    const wrong = session.question.answerIndex === 0 ? 1 : 0;
    const outcome = session.answer(wrong);
    expect(outcome.correct).toBe(false);
    expect(session.slips).toBe(1);
    expect(session.phase).toBe("playing");
    expect(session.correct).toBe(0);
  });

  it("passes tracing only at 70% coverage", () => {
    const session = new AlphabetLearningSession();
    session.start(71); // Write A-E starts with a write item
    expect(session.question.type).toBe("write");
    expect(session.writeAnswer(0.4).correct).toBe(false);
    expect(session.slips).toBe(1);
    expect(session.writeAnswer(0.7).correct).toBe(true);
  });

  it("clears a level at its target and unlocks the next one", () => {
    const session = new AlphabetLearningSession();
    session.start(1);
    for (let step = 0; step < session.target; step += 1) {
      const outcome = session.answer(session.question.answerIndex);
      expect(outcome.correct).toBe(true);
      if (session.phase === "reveal") session.tick(1000);
    }
    expect(session.phase).toBe("cleared");
    expect(session.correct).toBe(8);
    expect(session.unlocked).toBeGreaterThanOrEqual(2);
    expect(session.best).toBeGreaterThanOrEqual(1);
  });

  it("supports the legacy cheats", () => {
    const session = new AlphabetLearningSession();
    session.start(1);
    expect(session.toggleCheat("reveal")).toBe(true);
    expect(session.cheats.reveal).toBe(true);
    session.clearCheats();
    expect(session.cheats.reveal).toBe(false);

    expect(session.cheatLearn(5)).toBe(true);
    expect(session.correct).toBe(5);
    expect(session.cheatWin()).toBe(true);
    expect(session.phase).toBe("cleared");
  });

  it("skips a question without counting a slip", () => {
    const session = new AlphabetLearningSession();
    session.start(1);
    expect(session.skip()).toBe(true);
    expect(session.slips).toBe(0);
    expect(session.phase).toBe("reveal");
    expect(session.tick(500)).toBe(true);
    expect(session.seq).toBe(2);
  });
});
