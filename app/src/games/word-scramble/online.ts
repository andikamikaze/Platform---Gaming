import type { RaceDefinition } from "../../core/rooms/race-room";
import type { RaceQuizAdapter } from "../../core/rooms/race-quiz";
import { cleanWord } from "./logic";
import { CAMPAIGN_LEVELS, levelConfig, type WordScrambleLevel } from "./levels";

export const SCRAMBLE_RACE: RaceDefinition<WordScrambleLevel, string> = {
  rounds: 10,
  timeLimitMs: 30000,
  createQuestion(round, random) {
    const index = 1 + (Math.floor(random() * CAMPAIGN_LEVELS) + round * 11) % CAMPAIGN_LEVELS;
    return levelConfig(index);
  },
  judge(question, answer) {
    const correct = cleanWord(answer).toUpperCase() === question.word.toUpperCase();
    return { correct, points: correct ? 100 : 0 };
  },
  reveal(question) {
    return { answer: question.word, label: `${question.word} \u2014 ${question.clue}` };
  },
};

export const SCRAMBLE_ADAPTER: RaceQuizAdapter<WordScrambleLevel, string> = {
  prompt: (question) => `Susun: ${question.grid.split("").join(" ")}`,
  meta: (question) => question.clue,
  text: (question) => ({
    maxLength: question.word.length + 2,
    placeholder: "Ketik jawaban\u2026",
    allowed: /^[a-zA-Z]$/,
  }),
  answerLabel: (answer) => answer.toUpperCase(),
  correctLabel: (question) => question.word,
};
