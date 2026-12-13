import type { RaceDefinition } from "../../core/rooms/race-room";
import type { RaceQuizAdapter } from "../../core/rooms/race-quiz";
import { pocketColor } from "./logic";

export type RouletteColor = "red" | "black" | "green";

export interface RouletteQuestion {
  pocket: number;
}

export const ROULETTE_RACE: RaceDefinition<RouletteQuestion, RouletteColor> = {
  rounds: 10,
  timeLimitMs: 12000,
  createQuestion(_round, random) {
    return { pocket: Math.floor(random() * 37) };
  },
  judge(question, answer) {
    const color = question.pocket === 0 ? "green" : pocketColor(question.pocket);
    const correct = answer === color;
    return { correct, points: correct ? (color === "green" ? 500 : 100) : 0 };
  },
  reveal(question) {
    const color = question.pocket === 0 ? "green" : pocketColor(question.pocket);
    return { answer: color, label: `Pocket ${question.pocket} (${color})` };
  },
};

export const ROULETTE_ADAPTER: RaceQuizAdapter<RouletteQuestion, RouletteColor> = {
  prompt: () => "Warna apa yang keluar?",
  meta: () => "Roulette \u00b7 merah/hitam 100, hijau 500",
  choices: () => [
    { value: "red", label: "Merah" },
    { value: "black", label: "Hitam" },
    { value: "green", label: "Hijau (0)" },
  ],
  answerLabel: (answer) => answer,
  correctLabel: (question) =>
    question.pocket === 0 ? "green" : pocketColor(question.pocket),
};
