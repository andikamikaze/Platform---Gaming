import type { RaceDefinition } from "../../core/rooms/race-room";
import type { RaceQuizAdapter } from "../../core/rooms/race-quiz";
import { normalizeGuess, type EmojiGuessCard } from "./logic";
import { CAMPAIGN_LEVELS, levelConfig } from "./levels";

export const EMOJI_RACE: RaceDefinition<EmojiGuessCard, string> = {
  rounds: 10,
  timeLimitMs: 20000,
  createQuestion(round, random) {
    const index = 1 + (Math.floor(random() * CAMPAIGN_LEVELS) + round * 7) % CAMPAIGN_LEVELS;
    return levelConfig(index);
  },
  judge(question, answer) {
    const guess = normalizeGuess(answer);
    if (!guess) return null;
    const correct = guess === normalizeGuess(question.answer);
    return { correct, points: correct ? 100 : 0 };
  },
  reveal(question) {
    return { answer: question.answer, label: question.explanation };
  },
};

export const EMOJI_ADAPTER: RaceQuizAdapter<EmojiGuessCard, string> = {
  prompt: (question) => `${question.pics[0]} ${question.pics[1]}  ${question.question}`,
  meta: (question) => question.cat,
  choices: (question) => question.options.map((option) => ({ value: option, label: option })),
  answerLabel: (answer) => answer,
  correctLabel: (question) => question.answer,
};
