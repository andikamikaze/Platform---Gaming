import { h } from "../../app/dom";
import type { GameDefinition, GameInstance } from "../../engine/types";
import { cheatAction, cheatSection, type CheatLevelNav } from "../../shell/CheatMenu";
import type { GameShell } from "../../shell/GameShell";
import { SudokuScene } from "./scene";

class SudokuGame implements GameInstance {
  readonly scenes: GameInstance["scenes"];
  private readonly shell: GameShell;
  private readonly scene: SudokuScene;

  constructor(shell: GameShell) {
    this.shell = shell;
    this.scene = new SudokuScene(shell, {
      onHelp: () => this.help(),
      onCheats: () => this.cheats(),
    });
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
    this.shell.showCheats({
      note: "Assists flag the run: cheats still let you finish, but no best time is saved.",
      sections: [
        cheatSection("actions", "Actions", [
          cheatAction("reveal", "Reveal solution", () => this.scene.toggleRevealCheat()),
          cheatAction("fill", "Fill selected cell", () => this.scene.fillSelectedCheat()),
          cheatAction("random", "Fill 5 random cells", () => this.scene.fillFiveCheat()),
          cheatAction("notes", "Auto notes", () => this.scene.autoNotesCheat()),
          cheatAction("mistakes", "Reset mistakes", () => this.scene.resetMistakesCheat()),
          cheatAction("hints", "+3 hints", () => this.scene.addHintsCheat()),
          cheatAction("solve", "Solve everything", () => this.scene.solveCheat(), { variant: "primary" }),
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
    h("div", {}, h("h3", { text: title }), h("ul", {}, items.map((item) => h("li", { text: item }))));

  return h(
    "div",
    {},
    section("Goal", [
      "Fill the 9x9 grid so every row, column and 3x3 box holds the digits 1-9 exactly once.",
      "Given digits are locked. A wrong digit is not placed and costs a mistake - three mistakes end the run.",
      "Levels 1-100 are handcrafted puzzles with exactly one solution; level 101+ is a deterministic endless generator.",
    ]),
    section("Notes and hints", [
      "Notes mode writes pencil marks. A mark is only allowed when the digit is still possible for that cell, and marks are pruned automatically when a digit is placed.",
      "You start with 3 hints per run; a hint fills one empty cell for you.",
      "Best clean times are saved per level in gamespace.v2.sudoku.",
    ]),
    section("Desktop", [
      "Click a cell, then type 1-9. Shift+digit (or Notes mode) adds a note.",
      "Arrow keys or WASD move the selection; Backspace/Delete/0 clears notes.",
      "N toggles notes, T uses a hint, H opens help, C opens cheats, R restarts.",
      "P pauses; Esc closes dialogs. Right-click toggles notes mode.",
    ]),
    section("Mobile", [
      "Tap a cell, then tap a digit in the tray. The pad arrows move the selection.",
      "The NOTES, ERASE and HINT keys under the tray mirror the keyboard shortcuts.",
    ]),
    section("Campaign", [
      "Clearing a level unlocks the next one. Level 101+ keeps going with generated puzzles.",
      "Hints are limited; cheats are available for fun but never record a best time.",
    ]),
  );
}

export const sudokuGame: GameDefinition = {
  meta: {
    id: "sudoku",
    name: "Sudoku",
    category: "puzzle",
    catLabel: "Puzzle",
    pixelArt: true,
    description: "Fill the 9x9 grid so every row, column and box holds 1-9. 100 handcrafted levels, then endless 101+.",
    modes: ["solo"],
    layouts: ["single"],
    maxPlayers: 1,
    hiddenInfo: false,
    hud: [
      { key: "level", label: "LEVEL", initial: "1/100" },
      { key: "mistakes", label: "MISTAKES", initial: "0/3" },
      { key: "hints", label: "HINTS", initial: "3" },
      { key: "time", label: "TIME", initial: "0:00" },
      { key: "best", label: "BEST", initial: "—" },
      { key: "status", label: "STATUS", initial: "PLAY" },
    ],
    pad: {
      dpad: true,
      actions: [
        { id: "notes", label: "Notes", variant: "ghost" },
        { id: "erase", label: "Erase", variant: "ghost" },
        { id: "hint", label: "Hint", variant: "primary" },
      ],
    },
  },
  create({ shell }) {
    return new SudokuGame(shell);
  },
};
