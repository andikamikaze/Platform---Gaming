import type { GameDefinition, GameInstance } from "../../engine/types";
import type { GameShell } from "../../shell/GameShell";
import { WordScrambleScene } from "./scene";

class WordScrambleGame implements GameInstance {
  readonly scenes: GameInstance["scenes"];
  private readonly shell: GameShell;
  private readonly scene: WordScrambleScene;

  constructor(shell: GameShell) {
    this.shell = shell;
    this.scene = new WordScrambleScene(shell);
    this.scenes = [this.scene];
  }

  pause(paused: boolean): void {
    this.scene.setPaused(paused);
  }

  restart(): void {
    this.scene.restartLevel();
  }

  help(): void {
    this.shell.hideDialog("cheats");
    this.scene.openHelp();
  }

  cheats(): void {
    this.shell.hideDialog("help");
    this.scene.openCheats();
  }

  destroy(): void {}
}

export const wordScrambleGame: GameDefinition = {
  meta: {
    id: "word-scramble",
    name: "Word Scramble",
    category: "words",
    catLabel: "Word",
    description:
      "Unscramble curated word puzzles across 100 handcrafted levels, then endless generated levels from 101+.",
    modes: ["solo"],
    layouts: ["single"],
    maxPlayers: 1,
    hiddenInfo: false,
    hud: [
      { key: "level", label: "LEVEL", initial: "1/100" },
      { key: "score", label: "SCORE", initial: "0" },
      { key: "time", label: "TIME", initial: "30s" },
      { key: "solved", label: "SOLVED", initial: "0" },
      { key: "wrong", label: "WRONG", initial: "0/6" },
      { key: "best", label: "BEST", initial: "0" },
    ],
    pad: {
      dpad: false,
      actions: [
        { id: "del", label: "Del", variant: "ghost" },
        { id: "clear", label: "Clear", variant: "ghost" },
        { id: "submit", label: "Submit", variant: "primary" },
        { id: "skip", label: "Reveal", variant: "ghost" },
      ],
    },
  },
  create({ shell }) {
    return new WordScrambleGame(shell);
  },
};
