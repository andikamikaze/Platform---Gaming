import type { GameDefinition, GameInstance } from "../../engine/types";
import type { CheatLevelNav } from "../../shell/CheatMenu";
import type { GameShell } from "../../shell/GameShell";
import { NumberMergeScene } from "./scene";

class NumberMergeGame implements GameInstance {
  readonly scenes: GameInstance["scenes"];
  private readonly scene: NumberMergeScene;

  constructor(shell: GameShell) {
    this.scene = new NumberMergeScene(shell);
    this.scenes = [this.scene];
  }

  pause(paused: boolean): void {
    this.scene.setPaused(paused);
  }

  restart(): void {
    this.scene.restartRun();
  }

  newGame(): void {
    this.scene.newGame();
  }

  help(): void {
    this.scene.showHelp();
  }

  cheats(): void {
    this.scene.showCheats();
  }

  destroy(): void {}

  cheatLevels(): CheatLevelNav {
    return this.scene.cheatLevels();
  }
}

export const numberMergeGame: GameDefinition = {
  meta: {
    id: "number-merge",
    name: "Number Merge",
    category: "puzzle",
    catLabel: "Puzzle",
    description:
      "Drop blocks and merge equal numbers from every side. 100 handcrafted campaign levels, then endless 101+.",
    modes: ["solo"],
    layouts: ["single"],
    maxPlayers: 1,
    hiddenInfo: false,
    pixelArt: true,
    hud: [
      { key: "level", label: "LEVEL", initial: "1" },
      { key: "score", label: "SCORE", initial: "0" },
      { key: "best", label: "BEST", initial: "0" },
      { key: "goal", label: "GOAL", initial: "128" },
      { key: "next", label: "NEXT", initial: "2" },
    ],
    pad: {
      dpad: true,
      actions: [
        { id: "drop", label: "Drop", variant: "primary" },
        { id: "modes", label: "Modes", variant: "ghost" },
      ],
    },
  },
  create({ shell }) {
    return new NumberMergeGame(shell);
  },
};
