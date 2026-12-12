import type { RaceDefinition } from "../../core/rooms/race-room";
import type { RaceQuizAdapter } from "../../core/rooms/race-quiz";
import { CAMPAIGN_LEVELS, getWordGuessLevel, type WordGuessLevelData } from "./levels";

export const WORD_GUESS_RACE: RaceDefinition<WordGuessLevelData, string> = {
  rounds: 10,
  timeLimitMs: 30000,
  createQuestion(round, random) {
    const index = 1 + (Math.floor(random() * CAMPAIGN_LEVELS) + round * 17) % CAMPAIGN_LEVELS;
    return getWordGuessLevel(index).data;
  },
  judge(question, answer) {
    const correct = answer.trim().toUpperCase() === question.word.toUpperCase();
    return { correct, points: correct ? 100 : 0 };
  },
  reveal(question) {
    return { answer: question.word, label: `${question.word} \u2014 ${question.hint}` };
  },
};

export const WORD_GUESS_ADAPTER: RaceQuizAdapter<WordGuessLevelData, string> = {
  prompt: (question) => `Tebak kata ${question.word.length} huruf \u00b7 ${question.category}`,
  meta: (question) => question.hint,
  text: (question) => ({
    maxLength: question.word.length + 1,
    placeholder: "Ketik kata\u2026",
    allowed: /^[a-zA-Z]$/,
  }),
  answerLabel: (answer) => answer.toUpperCase(),
  correctLabel: (question) => question.word,
};
