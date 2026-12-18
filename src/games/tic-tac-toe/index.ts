import { h } from "../../app/dom";
import type { RoomContext } from "../../core/rooms/types";
import type { GameDefinition, GameInstance } from "../../engine/types";
import { cheatAction, cheatSection, cheatToggle, type CheatLevelNav } from "../../shell/CheatMenu";
import type { GameShell } from "../../shell/GameShell";
import type { OnlineTicAction, OnlineTicState } from "./online";
import { TicTacToeOnline } from "./online-controller";
import { TicTacToeOnlineScene } from "./online-scene";
import { TicTacToeScene } from "./scene";

class TicTacToeGame implements GameInstance {
  readonly scenes: GameInstance["scenes"];
  private readonly shell: GameShell;
  private readonly scene: TicTacToeScene | TicTacToeOnlineScene;
  private readonly online: TicTacToeOnline | null;

  constructor(shell: GameShell, room?: RoomContext) {
    this.shell = shell;
    if (room) {
      this.online = new TicTacToeOnline(room as RoomContext<OnlineTicState, OnlineTicAction>);
      this.scene = new TicTacToeOnlineScene(shell, this.online, { onHelp: () => this.help() });
    } else {
      this.online = null;
      this.scene = new TicTacToeScene(shell, {
        onHelp: () => this.help(),
        onCheats: () => this.cheats(),
      });
    }
    this.scenes = [this.scene];
  }

  startRoom(): void {
    this.online?.start();
  }

  pause(paused: boolean): void {
    this.scene.setPaused(paused);
  }

  restart(): void {
    this.scene.restartLevel();
  }

  newGame(): void {
    if (this.online || !(this.scene instanceof TicTacToeScene)) return;
    this.scene.newGame();
  }

  help(): void {
    this.shell.hideDialog("cheats");
    this.shell.showDialog("help", {
      title: "How to play",
      wide: true,
      body: this.online ? onlineHelpBody() : helpBody(),
      actions: [{ label: "Got it", variant: "primary" }],
    });
  }

  cheats(): void {
    this.shell.hideDialog("help");
    if (this.online) {
      this.shell.showCheats({
        note: "Cheats are disabled in online rooms.",
        sections: [
          cheatSection("online", "Online", [
            cheatAction("close", "Close", () => this.shell.hideDialog("cheats")),
          ]),
        ],
      });
      return;
    }
    const scene = this.scene as TicTacToeScene;
    this.shell.showCheats(() => ({
      note: "Offline only. Cheat-assisted wins still unlock the next level but do not count toward the best streak.",
      sections: [
        cheatSection("cheats", "Cheats", [
          cheatToggle("hint", "Hint (mark the best move)", scene.hintEnabled, () =>
            scene.toggleHintCheat(),
          ),
          cheatAction("best", "Play my best move now", () => {
            scene.playBestCheat();
            this.shell.hideDialog("cheats");
          }),
          cheatAction("undo", "Undo my last move", () => {
            scene.undoCheat();
            this.shell.hideDialog("cheats");
          }),
          cheatToggle("freeze", "Freeze bot next turn", scene.skipArmed, () =>
            scene.toggleSkipCheat(),
          ),
          cheatAction("skill", `Bot skill: ${scene.aiStrength}`, () =>
            scene.toggleDifficultyCheat(),
          ),
          cheatAction("puzzle", "Deal a practice puzzle", () => {
            scene.newPuzzle();
            this.shell.hideDialog("cheats");
          }),
        ]),
      ],
    }));
  }

  saveState(): unknown {
    if (this.online) return undefined;
    return (this.scene as TicTacToeScene).session.saveState();
  }

  loadState(state: unknown): void {
    if (this.online) return;
    (this.scene as TicTacToeScene).session.loadState(state);
  }

  cheatLevels(): CheatLevelNav {
    if (this.online || !(this.scene instanceof TicTacToeScene)) {
      return {
        level: 1,
        disabled: true,
        hint: "Cheats are disabled in online rooms.",
        select: () => {},
        next: () => {},
        prev: () => {},
      };
    }
    return this.scene.cheatLevels();
  }

  destroy(): void {
    this.online?.destroy();
  }
}

function onlineHelpBody(): HTMLElement {
  const section = (title: string, items: string[]): HTMLElement =>
    h("div", {}, h("h3", { text: title }), h("ul", {}, items.map((item) => h("li", { text: item }))));

  return h(
    "div",
    {},
    section("Online room", [
      "Share the 6-character room code. Seat P1 is X and opens; seat P2 is O.",
      "The host is authoritative: every move is validated and the board is synced to all players.",
      "The lobby hides automatically when the match starts.",
    ]),
    section("Controls", [
      "Click a cell, use 1-9, or move with the arrow keys and press Enter.",
      "Mobile: tap a cell or use the pad (arrows + Place).",
      "H help, P pause. Cheats are disabled online.",
    ]),
  );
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
    modes: ["soloBot", "room"],
    layouts: ["single"],
    maxPlayers: 2,
    hiddenInfo: false,
    pixelArt: true,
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
  create({ shell, room }) {
    return new TicTacToeGame(shell, room);
  },
};
