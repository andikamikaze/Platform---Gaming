import type { GameDefinition, GameInstance } from "../../engine/types";
import type { GameShell } from "../../shell/GameShell";
import { WordBuilderScene } from "./scene";

class WordBuilderGame implements GameInstance {
  readonly scenes: GameInstance["scenes"];
  private readonly scene: WordBuilderScene;

  constructor(shell: GameShell) {
    this.scene = new WordBuilderScene(shell);
    this.scenes = [this.scene];
  }

  pause(paused: boolean): void {
    this.scene.setPaused(paused);
  }

  restart(): void {
    this.scene.restartLevel();
  }

  help(): void {
    this.scene.openHelp();
  }

  cheats(): void {
    this.scene.openCheats();
  }

  destroy(): void {}
}

export const wordBuilderGame: GameDefinition = {
  meta: {
    id: "word-builder",
    name: "Word Builder",
    category: "words",
    catLabel: "Word",
    description:
      "Build words from a 7-letter rack and hit the target before the clock runs out. 100 handcrafted levels, then endless 101+.",
    modes: ["solo"],
    layouts: ["single"],
    maxPlayers: 1,
    hiddenInfo: false,
    hud: [
      { key: "level", label: "LEVEL", initial: "1" },
      { key: "words", label: "WORDS", initial: "0/6" },
      { key: "score", label: "SCORE", initial: "0" },
      { key: "time", label: "TIME", initial: "90s" },
      { key: "best", label: "BEST", initial: "0" },
    ],
    pad: {
      dpad: false,
      actions: [
        { id: "back", label: "Del", variant: "ghost" },
        { id: "clear", label: "Clear", variant: "ghost" },
        { id: "shuffle", label: "Mix", variant: "ghost" },
        { id: "skip", label: "Skip", variant: "ghost" },
        { id: "submit", label: "Go", variant: "primary" },
      ],
    },
  },
  create({ shell }) {
    return new WordBuilderGame(shell);
  },
};
