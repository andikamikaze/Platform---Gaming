/*
 * True or False as a race room: each round deals one statement from the
 * legacy bank, every player answers true/false, the host scores it.
 */
import type { RaceDefinition } from "../../core/rooms/race-room";
import type { TfQuestion } from "./logic";
import { QUESTION_BANK } from "./levels";

export const TF_RACE: RaceDefinition<TfQuestion, boolean> = {
  rounds: 10,
  timeLimitMs: 15000,
  createQuestion(round, random) {
    const offset = Math.floor(random() * QUESTION_BANK.length);
    const index = (offset + round * 37) % QUESTION_BANK.length;
    return QUESTION_BANK[index] ?? QUESTION_BANK[0]!;
  },
  judge(question, answer) {
    const correct = answer === question.a;
    return { correct, points: correct ? 100 : 0 };
  },
  reveal(question) {
    return { answer: question.a, label: question.w };
  },
};
