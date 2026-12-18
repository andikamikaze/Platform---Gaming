import { h } from "../../app/dom";
import type { GameDefinition, GameInstance } from "../../engine/types";
import { cheatAction, cheatSection, type CheatLevelNav } from "../../shell/CheatMenu";import type { GameShell } from "../../shell/GameShell";
import { SlidingPuzzleScene } from "./scene";

class SlidingPuzzleGame implements GameInstance {
  readonly scenes: GameInstance["scenes"];
  private readonly shell: GameShell;
  private readonly scene: SlidingPuzzleScene;

  constructor(shell: GameShell) {
    this.shell = shell;
    this.scene = new SlidingPuzzleScene(shell);
    this.scenes = [this.scene];
  }

  pause(paused: boolean): void {
    this.scene.setPaused(paused);
  }

  restart(): void {
    this.scene.restartLevel();
  }

  newGame(): void {
    this.scene.newGame();
  }

  help(): void {
    this.shell.showDialog("help", {
      title: "How to play",
      wide: true,
      body: helpBody(),
      actions: [{ label: "Got it", variant: "primary" }],
    });
  }

  cheats(): void {
    const run = (action: () => void): void => {
      action();
      this.shell.hideDialog("cheats");
    };
    this.shell.showCheats({
      sections: [
        cheatSection("board", "Board", [
          cheatAction("solve", "Solve the board", () => run(() => this.scene.solveCheat())),
          cheatAction("hint", "Highlight a misplaced tile", () => run(() => this.scene.hint())),
          cheatAction("shuffle", "Reshuffle level", () => run(() => this.scene.shuffleCheat())),
          cheatAction("clock", "Reset the clock", () => run(() => this.scene.resetTimeCheat())),
        ]),
      ],
    });
  }

  cheatLevels(): CheatLevelNav {
    return this.scene.cheatLevels();
  }

  destroy(): void {}
}

function helpBody(): HTMLElement {
  const section = (title: string, items: string[]): HTMLElement =>
    h(
      "div",
      {},
      h("h3", { text: title }),
      h("ul", {}, items.map((item) => h("li", { text: item }))),
    );

  return h(
    "div",
    {},
    section("Desktop", [
      "Click a tile next to the gap to slide it.",
      "Arrow keys slide the neighbouring tile.",
      "R restarts the level, N opens the next level after a win.",
      "P pauses; Esc closes dialogs.",
    ]),
    section("Mobile", [
      "Tap a tile or use the on-screen D-pad.",
      "Cheats and Pause are in the top bar.",
    ]),
    section("Campaign", [
      "Levels 1-100 are handcrafted boards.",
      "Level 101+ is an endless generated campaign.",
      "Progress and best scores are saved automatically.",
    ]),
    section("Rules", [
      "Order the tiles 1..N-1, leaving the gap at the end.",
      "A green check marks a tile in its final spot.",
      "Every generated shuffle is solvable.",
    ]),
  );
}

export const slidingPuzzleGame: GameDefinition = {
  meta: {
    id: "sliding-puzzle",
    name: "Sliding Puzzle",
    category: "puzzle",
    catLabel: "Puzzle",
    description: "Slide tiles into the gap and order the board. 100 handcrafted levels, then endless 101+.",
    modes: ["solo"],
    layouts: ["single"],
    maxPlayers: 1,
    hiddenInfo: false,
    pixelArt: true,
    hud: [
      { key: "level", label: "LEVEL", initial: "1" },
      { key: "score", label: "SCORE", initial: "0" },
      { key: "best", label: "BEST", initial: "—" },
      { key: "time", label: "TIME", initial: "0:00" },
      { key: "moves", label: "MOVES", initial: "0" },
    ],
    pad: { dpad: true },
  },
  create({ shell }) {
    return new SlidingPuzzleGame(shell);
  },
};
