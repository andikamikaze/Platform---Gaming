/*
 * Crossword Mini game definition: wires the legacy campaign rules into the
 * shared GameShell (HUD chips, dialogs, pause, touch pad) and the Phaser scene.
 */
import { h } from "../../app/dom";
import type { GameDefinition, GameInstance } from "../../engine/types";
import type { GameShell } from "../../shell/GameShell";
import { CrosswordMiniScene } from "./scene";

class CrosswordMiniGame implements GameInstance {
  readonly scenes: GameInstance["scenes"];
  private readonly shell: GameShell;
  private readonly scene: CrosswordMiniScene;

  constructor(shell: GameShell) {
    this.shell = shell;
    this.scene = new CrosswordMiniScene(shell, {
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

  help(): void {
    this.shell.showDialog("help", {
      title: "How to play",
      wide: true,
      body: helpBody(),
      actions: [{ label: "Got it", variant: "primary" }],
    });
  }

  cheats(): void {
    this.shell.showDialog("cheats", {
      title: "Cheats",
      body: h("p", {
        class: "shell-cheat-note",
        text: "Assists flag the run: it still unlocks the next level, but the best score is not saved.",
      }),
      actions: [
        { label: "Reveal letter", onClick: () => this.scene.hint() },
        { label: "Reveal word", onClick: () => this.scene.revealWordCheat() },
        { label: "Peek (2s)", onClick: () => this.scene.peekCheat() },
        { label: "Solve grid", variant: "primary", onClick: () => this.scene.solveCheat() },
      ],
    });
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
      "Fill every white square of the 5x5 grid using the Across and Down clues.",
      "The grid numbers match the clue numbers; black squares are not playable.",
    ]),
    section("Desktop", [
      "Arrow keys move around the grid; click a cell to select it.",
      "Type A-Z to place a letter. A correct letter locks in and scores one point.",
      "Enter or Space switches Across/Down; Tab jumps to the next word; Backspace steps back.",
      "Shift+H help, Shift+C cheats, Shift+P pause, Shift+R restart while typing letters.",
      "H, C, P and R work without Shift when you are not typing a letter.",
    ]),
    section("Mobile", [
      "Tap a cell, then tap letters on the on-screen keyboard.",
      "The pad arrows move around the grid; Dir switches Across/Down, Word jumps to the next clue.",
      "Keys toggles the on-screen keyboard; Hint reveals one letter.",
    ]),
    section("Rules", [
      "This is a singleplayer puzzle - no bot and no turns to wait for.",
      "A wrong letter is marked briefly and counts as a miss; try again in the same cell.",
      "The puzzle is complete when every white cell is filled.",
    ]),
    section("Campaign", [
      "Levels 1-100 are handcrafted grids; 101+ is the endless generated campaign.",
      "Progress and best scores are saved automatically in gamespace.v2.crossword-mini.",
    ]),
  );
}

export const crosswordMiniGame: GameDefinition = {
  meta: {
    id: "crossword-mini",
    name: "Crossword Mini",
    category: "words",
    catLabel: "Word",
    description:
      "Solve a 5x5 mini crossword at your own pace, one letter at a time. 100 handcrafted grids, then endless 101+.",
    modes: ["solo"],
    layouts: ["single"],
    maxPlayers: 1,
    hiddenInfo: false,
    hud: [
      { key: "level", label: "LEVEL", initial: "1/100" },
      { key: "letters", label: "LETTERS", initial: "0" },
      { key: "misses", label: "MISSES", initial: "0" },
      { key: "left", label: "LEFT", initial: "0" },
      { key: "best", label: "BEST", initial: "—" },
      { key: "status", label: "STATUS", initial: "Solving" },
    ],
    pad: {
      dpad: true,
      actions: [
        { id: "dir", label: "Dir", variant: "ghost" },
        { id: "next", label: "Word", variant: "ghost" },
        { id: "del", label: "Del", variant: "ghost" },
        { id: "hint", label: "Hint", variant: "ghost" },
        { id: "keys", label: "Keys", variant: "primary" },
      ],
    },
  },
  create({ shell }) {
    return new CrosswordMiniGame(shell);
  },
};
