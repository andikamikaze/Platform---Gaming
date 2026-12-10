import { h } from "../../app/dom";
import type { GameDefinition, GameInstance } from "../../engine/types";
import type { GameShell } from "../../shell/GameShell";
import { TicTacToeScene } from "./scene";

class TicTacToeGame implements GameInstance {
  readonly scenes: GameInstance["scenes"];
  private readonly shell: GameShell;
  private readonly scene: TicTacToeScene;

  constructor(shell: GameShell) {
    this.shell = shell;
    this.scene = new TicTacToeScene(shell, {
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
    this.shell.showDialog("cheats", {
      title: "Cheats",
      body: h("p", {
        class: "shell-cheat-note",
        text: "Offline only. Cheat-assisted wins still unlock the next level but do not count toward the best streak.",
      }),
      actions: [
        {
          label: `Hint (mark the best move): ${scene.hintEnabled ? "ON" : "OFF"}`,
          close: false,
          onClick: () => {
            scene.toggleHintCheat();
            this.cheats();
          },
        },
        {
          label: "Play my best move now",
          onClick: () => scene.playBestCheat(),
        },
        {
          label: "Undo my last move",
          onClick: () => scene.undoCheat(),
        },
        {
          label: `Freeze bot next turn: ${scene.skipArmed ? "ARMED" : "ARM"}`,
          close: false,
          onClick: () => {
            scene.toggleSkipCheat();
            this.cheats();
          },
        },
        {
          label: `Bot skill: ${scene.aiStrength}`,
          close: false,
          onClick: () => {
            scene.toggleDifficultyCheat();
            this.cheats();
          },
        },
        {
          label: "Deal a practice puzzle",
          onClick: () => scene.newPuzzle(),
        },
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
    section("Rules", [
      "Place your mark on an empty cell. Three in a row, column or diagonal wins.",
      "Each campaign level starts from a set position where you move first and can force a win - find it.",
      "X is blue and always opens the game; O is red. You may play either mark depending on the level.",
      "Campaign: 100 handcrafted levels, then endless 101+ from a deterministic generator.",
    ]),
    section("Desktop", [
      "Click a cell to place your mark.",
      "Keys 1-9 place directly (left to right, top to bottom).",
      "Arrow keys move the cursor; Enter or Space places.",
      "H help, C cheats, I hint, N practice puzzle, R restart, P pause, Esc closes dialogs.",
    ]),
    section("Mobile", [
      "Tap a cell to place your mark.",
      "The pad: arrows move the cursor, Place marks the cell, Hint marks the best move.",
      "Help, Cheats, Pause and Restart live in the top bar.",
    ]),
    section("Campaign", [
      "Winning a level unlocks the next one; progress and best streak are saved in gamespace.v2.tic-tac-toe.",
      "A draw or a loss keeps you on the same level - retry it from the result dialog.",
      "Cheats: hint, auto-play, undo, freeze the bot once, or lower its skill.",
    ]),
  );
}

export const ticTacToeGame: GameDefinition = {
  meta: {
    id: "tic-tac-toe",
    name: "Tic Tac Toe",
    category: "board",
    catLabel: "Board",
    description:
      "Line up three marks. Blue X versus red O with a minimax bot. 100 handcrafted levels, then endless 101+.",
    modes: ["soloBot"],
    layouts: ["single"],
    maxPlayers: 1,
    hiddenInfo: false,
    hud: [
      { key: "turn", label: "TURN", initial: "X" },
      { key: "status", label: "STATUS", initial: "Your turn" },
      { key: "you", label: "YOU", initial: "X" },
      { key: "level", label: "LEVEL", initial: "1/100" },
      { key: "score", label: "SCORE", initial: "0W \u00b7 0L \u00b7 0D" },
      { key: "streak", label: "STREAK", initial: "0" },
      { key: "best", label: "BEST", initial: "\u2014" },
    ],
    pad: {
      dpad: true,
      actions: [
        { id: "place", label: "Place", variant: "primary" },
        { id: "hint", label: "Hint", variant: "ghost" },
      ],
    },
  },
  create({ shell }) {
    return new TicTacToeGame(shell);
  },
};
