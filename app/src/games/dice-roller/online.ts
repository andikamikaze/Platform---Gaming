import type { RaceDefinition } from "../../core/rooms/race-room";
import type { RaceQuizAdapter } from "../../core/rooms/race-quiz";
import { rollDice } from "./logic";

export type Parity = "even" | "odd";

export interface DiceQuestion {
  dice: number[];
  sum: number;
}

export const DICE_RACE: RaceDefinition<DiceQuestion, Parity> = {
  rounds: 10,
  timeLimitMs: 10000,
  createQuestion(_round, random) {
    const dice = rollDice(2, random);
    return { dice, sum: dice.reduce((total, value) => total + value, 0) };
  },
  judge(question, answer) {
    const correct = answer === (question.sum % 2 === 0 ? "even" : "odd");
    return { correct, points: correct ? 100 : 0 };
  },
  reveal(question) {
    const parity: Parity = question.sum % 2 === 0 ? "even" : "odd";
    return { answer: parity, label: `${question.dice.join(" + ")} = ${question.sum} (${parity})` };
  },
};

export const DICE_ADAPTER: RaceQuizAdapter<DiceQuestion, Parity> = {
  prompt: () => "Jumlah dua dadu: genap atau ganjil?",
  meta: () => "RNG dadu dijalankan host",
  choices: () => [
    { value: "even", label: "Genap" },
    { value: "odd", label: "Ganjil" },
  ],
  answerLabel: (answer) => answer,
  correctLabel: (question) => (question.sum % 2 === 0 ? "even" : "odd"),
};
