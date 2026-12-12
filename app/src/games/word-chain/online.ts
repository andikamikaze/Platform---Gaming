import type { RaceDefinition } from "../../core/rooms/race-room";
import type { RaceQuizAdapter } from "../../core/rooms/race-quiz";
import {
  DICTIONARY,
  isDictionaryWord,
  lastLetter,
  links,
  sanitizeWord,
} from "./logic";
import { CAMPAIGN_LEVELS, levelConfig, type WordChainLevel } from "./levels";

function sampleLink(start: string): string {
  return DICTIONARY.find((word) => word.length >= 3 && links(start, word)) ?? start;
}

export const CHAIN_RACE: RaceDefinition<WordChainLevel, string> = {
  rounds: 10,
  timeLimitMs: 25000,
  createQuestion(round, random) {
    const index = 1 + (Math.floor(random() * CAMPAIGN_LEVELS) + round * 19) % CAMPAIGN_LEVELS;
    return levelConfig(index);
  },
  judge(question, answer) {
    const word = sanitizeWord(answer);
    const correct = isDictionaryWord(word) && links(question.start, word);
    return { correct, points: correct ? 100 : 0 };
  },
  reveal(question) {
    const sample = sampleLink(question.start);
    return { answer: sample, label: `Contoh: ${question.start} \u2192 ${sample}` };
  },
};

export const CHAIN_ADAPTER: RaceQuizAdapter<WordChainLevel, string> = {
  prompt: (question) =>
    `Kata berikutnya harus berawalan "${lastLetter(question.start)}" setelah "${question.start}"`,
  meta: (question) => question.theme,
  text: () => ({ maxLength: 12, placeholder: "Ketik kata\u2026", allowed: /^[a-zA-Z]$/ }),
  answerLabel: (answer) => sanitizeWord(answer),
  correctLabel: (question) => sampleLink(question.start),
};
