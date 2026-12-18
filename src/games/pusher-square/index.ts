import { h } from "../../app/dom";
import type { GameDefinition, GameInstance } from "../../engine/types";
import { cheatAction, cheatSection, type CheatLevelNav } from "../../shell/CheatMenu";
import type { GameShell } from "../../shell/GameShell";
import { PusherScene } from "./scene";

class PusherSquareGame implements GameInstance {
  readonly scenes: GameInstance["scenes"];
  private readonly shell: GameShell;
  private readonly scene: PusherScene;

  constructor(shell: GameShell) {
    this.shell = shell;
    this.scene = new PusherScene(shell, {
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
    const scene = this.scene;
    this.shell.showCheats({
      note: "Cheats are for testing and practice. Cheat runs are not saved as personal bests.",
      sections: [
        cheatSection("actions", "Actions", [
          cheatAction("unlock", "Unlock all levels", () => {
            this.shell.hideDialog("cheats");
            scene.unlockCheat();
          }),
          cheatAction("skip", "Skip level", () => {
            this.shell.hideDialog("cheats");
            scene.skipCheat();
          }),
          cheatAction("solve", "Complete level", () => {
            this.shell.hideDialog("cheats");
            scene.solveCheat();
          }),
          cheatAction("hint", "Show hint", () => {
            this.shell.hideDialog("cheats");
            scene.showHint();
          }),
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
    section("Desktop", [
      "Arrow keys or WASD move the pusher.",
      "Z or Ctrl+Z undoes the last move.",
      "R restarts the level, I shows a hint.",
      "L opens the level list, H opens help, C opens cheats.",
      "N goes to the next level after a win.",
    ]),
    section("Mobile", [
      "Swipe on the board or use the on-screen D-pad to move.",
      "The pad also has Undo, Hint and Levels buttons.",
    ]),
    section("Board", [
      "Silver checker tiles are walkable floor.",
      "Raised gray blocks are walls - you cannot walk or push through them.",
      "Push wooden crates onto the yellow goal rings.",
      "A crate turns green once it sits on a goal.",
      "Moves and pushes are counted in the wells above the board.",
    ]),
    section("Rules", [
      "Push every block onto a target tile.",
      "A block can only be pushed into empty floor or a target - never into a wall or another block.",
      "Blocks cannot be pulled, so plan each push before you make it.",
      "Undo and restart are always available if you get stuck.",
      "Fewer moves earn more stars: 3 stars at par, 2 within 25% over par, otherwise 1.",
    ]),
    section("Campaign", [
      "Levels 1-100 are handcrafted Sokoban boards.",
      "Level 101+ is a deterministic endless generator - every generated level is solvable.",
      "Progress, best moves and stars are saved on this device.",
    ]),
  );
}

export const pusherSquareGame: GameDefinition = {
  meta: {
    id: "pusher-square",
    name: "Pusher Square",
    category: "puzzle",
    catLabel: "Puzzle",
    description:
      "Push every block onto a target. 100 handcrafted Sokoban levels, then endless generated levels with undo, hints and stars.",
    modes: ["solo"],
    layouts: ["single"],
    maxPlayers: 1,
    hiddenInfo: false,
    pixelArt: true,
    hud: [
      { key: "level", label: "LEVEL", initial: "1/100" },
      { key: "moves", label: "MOVES", initial: "0" },
      { key: "best", label: "BEST", initial: "—" },
      { key: "par", label: "PAR", initial: "0" },
      { key: "stars", label: "STARS", initial: "☆☆☆" },
    ],
    pad: {
      dpad: true,
      actions: [
        { id: "undo", label: "Undo", variant: "ghost" },
        { id: "hint", label: "Hint", variant: "ghost" },
        { id: "levels", label: "Levels", variant: "ghost" },
      ],
    },
  },
  create({ shell }) {
    return new PusherSquareGame(shell);
  },
};
