import type { RaceDefinition } from "../../core/rooms/race-room";
import type { RaceQuizAdapter } from "../../core/rooms/race-quiz";
import { LABELS, type PatternTile } from "./logic";
import { CAMPAIGN_LEVELS, levelConfig, type PatternPartyLevel } from "./levels";

function tileLabel(tile: PatternTile): string {
  return `${tile.color} ${tile.shape}`;
}

export const PATTERN_RACE: RaceDefinition<PatternPartyLevel, number> = {
  rounds: 10,
  timeLimitMs: 15000,
  createQuestion(round, random) {
    const index = 1 + (Math.floor(random() * CAMPAIGN_LEVELS) + round * 43) % CAMPAIGN_LEVELS;
    return levelConfig(index);
  },
  judge(question, answer) {
    const correct = answer === question.answerIdx;
    return { correct, points: correct ? 100 : 0 };
  },
  reveal(question) {
    return {
      answer: question.answerIdx,
      label: tileLabel(question.options[question.answerIdx] ?? question.seq[0]!),
    };
  },
};

export const PATTERN_ADAPTER: RaceQuizAdapter<PatternPartyLevel, number> = {
  prompt: (question) =>
    `${question.seq
      .slice(0, 4)
      .map(tileLabel)
      .join(" \u2192 ")} \u2192 ?`,
  meta: (question) => LABELS[question.kind],
  choices: (question) =>
    question.options.map((tile, index) => ({ value: index, label: tileLabel(tile) })),
  answerLabel: (answer) => `#${answer + 1}`,
  correctLabel: (question) => `#${question.answerIdx + 1}`,
};
