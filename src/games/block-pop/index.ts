import { h } from "../../app/dom";
import type { GameDefinition, GameInstance } from "../../engine/types";
import { cheatAction, cheatSection, type CheatLevelNav } from "../../shell/CheatMenu";
import type { GameShell } from "../../shell/GameShell";
import { BlockPopScene } from "./scene";

class BlockPopGame implements GameInstance {
  readonly scenes: GameInstance["scenes"];
  private readonly shell: GameShell;
  private readonly scene: BlockPopScene;

  constructor(shell: GameShell) {
    this.shell = shell;
    this.scene = new BlockPopScene(shell, {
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
    this.shell.hideDialog("cheats");
    this.shell.showDialog("help", {
      title: "How to play",
      wide: true,
      body: helpBody(),
      actions: [{ label: "Got it", variant: "primary" }],
    });
  }

  cheats(): void {
    this.shell.hideDialog("help");
    this.shell.showCheats({
      note: "Cheat runs are not saved as personal bests or campaign progress.",
      sections: [
        cheatSection("actions", "Actions", [
          cheatAction("moves", "+5 moves", () => this.scene.cheatMoves()),
          cheatAction("score", "+500 score", () => this.scene.cheatScore()),
          cheatAction("power", "Spawn power-up", () => this.scene.cheatPower()),
          cheatAction("clear", "Clear one color", () => this.scene.cheatClear(), { variant: "primary" }),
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
      "Clear the level goal before you run out of moves.",
      "Goals can be a target score, collecting a specific color, or both.",
    ]),
    section("Controls", [
      "Tap a group of 2 or more adjacent blocks of the same color to pop them.",
      "Single isolated blocks do nothing and do not consume a move.",
      "Hint highlights a good move; Shuffle deals a fresh board layout.",
    ]),
    section("Power-ups", [
      "Rocket (group 6-7): tap it to clear a row or column.",
      "Bomb (group 8-9): tap it to clear a 3x3 area.",
      "Rainbow (group 10+): tap it to clear all blocks of one color.",
      "Power-ups appear at the tapped cell and consume 1 move when used.",
    ]),
    section("Desktop", [
      "Arrow keys move the cursor, Enter or Space pops the selected cell.",
      "H opens help, C opens cheats, P pauses; Esc closes dialogs.",
    ]),
    section("Mobile", [
      "Tap blocks directly, or use the pad: arrows move, Hint and Shuffle act.",
    ]),
    section("Campaign", [
      "Levels 1-100 are handcrafted; 101+ is a deterministic endless campaign.",
      "Progress, stars and best score are saved in gamespace.v2.block-pop.",
    ]),
  );
}

export const blockPopGame: GameDefinition = {
  meta: {
    id: "block-pop",
    name: "Block Pop",
    category: "puzzle",
    catLabel: "Puzzle",
    description:
      "Tap groups of matching blocks to pop them, trigger power-ups, and clear level goals. 100 handcrafted levels, then endless 101+.",
    modes: ["solo"],
    layouts: ["single"],
    maxPlayers: 1,
    hiddenInfo: false,
    pixelArt: true,
    hud: [
      { key: "level", label: "LEVEL", initial: "1/100" },
      { key: "goal", label: "GOAL", initial: "—" },
      { key: "score", label: "SCORE", initial: "0" },
      { key: "best", label: "BEST", initial: "0" },
      { key: "moves", label: "MOVES", initial: "0" },
    ],
    pad: {
      dpad: true,
      actions: [
        { id: "hint", label: "Hint" },
        { id: "shuffle", label: "Shuffle", variant: "ghost" },
      ],
    },
  },
  create({ shell }) {
    return new BlockPopGame(shell);
  },
};
