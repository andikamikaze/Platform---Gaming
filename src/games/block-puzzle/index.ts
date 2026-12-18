import { h } from "../../app/dom";
import type { GameDefinition, GameInstance } from "../../engine/types";
import { cheatAction, cheatSection, type CheatLevelNav } from "../../shell/CheatMenu";
import type { GameShell } from "../../shell/GameShell";
import { BlockPuzzleScene } from "./scene";

class BlockPuzzleGame implements GameInstance {
  readonly scenes: GameInstance["scenes"];
  private readonly shell: GameShell;
  private readonly scene: BlockPuzzleScene;

  constructor(shell: GameShell) {
    this.shell = shell;
    this.scene = new BlockPuzzleScene(shell, {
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
      note: "Cheat runs are not saved as personal bests. Hints are limited to three per level.",
      sections: [
        cheatSection("actions", "Actions", [
          cheatAction("colorblind", "Color-blind patterns (toggle)", () => {
            this.shell.hideDialog("cheats");
            this.scene.toggleColorBlind();
          }),
          cheatAction("reveal", "Reveal one piece", () => {
            this.shell.hideDialog("cheats");
            this.scene.revealCheat();
          }),
          cheatAction(
            "solve",
            "Solve level",
            () => {
              this.shell.hideDialog("cheats");
              this.scene.solveCheat();
            },
            { variant: "primary" },
          ),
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
      "Fill every cell of the 8x8 board using all pieces in the tray.",
      "Pieces cannot overlap, leave the board, or cover locked pieces.",
      "Locked pieces (thick outline) are pre-placed and cannot be moved.",
    ]),
    section("Desktop", [
      "Drag a piece from the tray onto the board, or drag a placed piece to move it.",
      "Click a piece to select it, then press R to rotate or F to flip.",
      "Double-click a piece to flip it. Ctrl+Z or U undoes a move.",
      "H opens help, C opens cheats, P pauses; Esc closes dialogs.",
    ]),
    section("Mobile", [
      "Drag pieces with your finger; tap a piece to select it.",
      "Use the pad buttons for Undo, Hint, Rotate and Flip.",
      "Double-tap a selected piece to flip it.",
    ]),
    section("Hints and stars", [
      "Each level gives three hints that highlight a piece's correct spot.",
      "Three stars need no hints and a finish under par time; one hint or a slow finish gives two.",
      "Stars add up to your score, and the best score is kept on this device.",
    ]),
    section("Campaign", [
      "Levels 1-100 are handcrafted tilings; 101+ is the endless generated campaign.",
      "Progress and best scores are saved automatically in gamespace.v2.block-puzzle.",
    ]),
  );
}

export const blockPuzzleGame: GameDefinition = {
  meta: {
    id: "block-puzzle",
    name: "Block Puzzle",
    category: "puzzle",
    catLabel: "Puzzle",
    description:
      "Fit every polyomino piece onto the 8x8 board. 100 handcrafted levels, then endless 101+. Relax mode.",
    modes: ["solo"],
    layouts: ["single"],
    maxPlayers: 1,
    hiddenInfo: false,
    pixelArt: true,
    hud: [
      { key: "level", label: "LEVEL", initial: "1" },
      { key: "tier", label: "TIER", initial: "Beginner" },
      { key: "score", label: "SCORE", initial: "0" },
      { key: "best", label: "BEST", initial: "0" },
      { key: "time", label: "TIME", initial: "0:00" },
      { key: "moves", label: "MOVES", initial: "0" },
      { key: "hints", label: "HINTS", initial: "3" },
      { key: "left", label: "LEFT", initial: "0" },
    ],
    pad: {
      dpad: false,
      actions: [
        { id: "undo", label: "Undo" },
        { id: "hint", label: "Hint" },
        { id: "rotate", label: "Rotate" },
        { id: "flip", label: "Flip" },
      ],
    },
  },
  create({ shell }) {
    return new BlockPuzzleGame(shell);
  },
};
