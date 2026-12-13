import type { RaceDefinition } from "../../core/rooms/race-room";
import type { RaceQuizAdapter } from "../../core/rooms/race-quiz";
import { CAMPAIGN_LEVELS, getWordleLevel, type WordleLevelData } from "./levels";
import { normalizeWord } from "./logic";

export const WORDLE_RACE: RaceDefinition<WordleLevelData, string> = {
  rounds: 10,
  timeLimitMs: 25000,
  createQuestion(round, random) {
    const index = 1 + (Math.floor(random() * CAMPAIGN_LEVELS) + round * 29) % CAMPAIGN_LEVELS;
    return getWordleLevel(index).data;
  },
  judge(question, answer) {
    const guess = normalizeWord(answer);
    if (!guess) return null;
    const correct = guess === normalizeWord(question.answer);
    return { correct, points: correct ? 100 : 0 };
  },
  reveal(question) {
    return { answer: question.answer, label: `${question.answer} \u2014 ${question.clue}` };
  },
};

export const WORDLE_ADAPTER: RaceQuizAdapter<WordleLevelData, string> = {
  prompt: () => "Tebak kata 5 huruf",
  meta: (question) => question.clue,
  text: () => ({ maxLength: 5, placeholder: "5 huruf\u2026", allowed: /^[a-zA-Z]$/ }),
  answerLabel: (answer) => answer.toUpperCase(),
  correctLabel: (question) => question.answer,
};
