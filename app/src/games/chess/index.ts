import { h } from "../../app/dom";
import type { RoomContext } from "../../core/rooms/types";
import type { GameDefinition, GameInstance } from "../../engine/types";
import type { GameShell } from "../../shell/GameShell";
import type { OnlineChessAction, OnlineChessState } from "./online";
import { ChessScene } from "./scene";

class ChessGame implements GameInstance {
  readonly scenes: GameInstance["scenes"];
  private readonly shell: GameShell;
  private readonly scene: ChessScene;

  constructor(shell: GameShell, room?: RoomContext) {
    this.shell = shell;
    this.scene = new ChessScene(shell, {
      onHelp: () => this.help(),
      onCheats: () => this.cheats(),
    });
    if (room) {
      this.scene.session.enableOnline(room as RoomContext<OnlineChessState, OnlineChessAction>);
    }
    this.scenes = [this.scene];
  }

  startRoom(): void {
    this.scene.session.startOnline();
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
    if (scene.session.onlineMode) {
      this.shell.showDialog("cheats", {
        title: "Cheats",
        body: h("p", { class: "shell-cheat-note", text: "Cheats are disabled in online rooms." }),
        actions: [{ label: "Close" }],
      });
      return;
    }
    const toggle = (label: string, on: boolean, onClick: () => void) => ({
      label: `${label}: ${on ? "ON" : "OFF"}`,
      close: false,
      onClick: () => {
        onClick();
        this.cheats();
      },
    });
    this.shell.showDialog("cheats", {
      title: "Cheats & options",
      body: h("p", {
        class: "shell-cheat-note",
        text: "Cheats are offline only. Cheat runs still clear the level but are not saved as best scores.",
      }),
      actions: [
        {
          label: `Mode: ${scene.modeLabel} (tap to switch)`,
          close: false,
          onClick: () => {
            scene.cycleMode();
            this.cheats();
          },
        },
        {
          label: `Bot skill: ${scene.aiLabel} (tap to change)`,
          close: false,
          onClick: () => {
            scene.cycleElo();
            this.cheats();
          },
        },
        { label: "Best move hint", onClick: () => scene.requestHint() },
        { label: "Undo my last move", onClick: () => scene.undoCheat() },
        { label: "Skip opponent turn", onClick: () => scene.cheatSkip() },
        {
          label: "Remove an enemy piece (then tap it)",
          close: false,
          onClick: () => {
            scene.armCheat("remove");
            this.cheats();
          },
        },
        {
          label: "Promote a pawn (then tap it)",
          close: false,
          onClick: () => {
            scene.armCheat("promote");
            this.cheats();
          },
        },
        toggle("Freeze bot", scene.freezeEnabled, () => scene.toggleFreeze()),
        { label: "Flip board", onClick: () => scene.flipBoard() },
        { label: "Previous level", onClick: () => scene.previousLevel() },
        { label: "Next level", onClick: () => scene.nextLevel() },
      ],
    });
  }

  destroy(): void {
    this.scene.session.destroyOnline();
  }
}

function helpBody(): HTMLElement {
  const section = (title: string, items: string[]): HTMLElement =>
    h("div", {}, h("h3", { text: title }), h("ul", {}, items.map((item) => h("li", { text: item }))));

  return h(
    "div",
    {},
    section("Goal", [
      "Win the position against the cat bot: deliver checkmate, or reach the material advantage the level asks for.",
      "The campaign has 100 handcrafted levels, then endless 101+ setups. Clear a level to unlock the next.",
    ]),
    section("Rules", [
      "Standard chess: pieces move by their usual rules and you may never leave your king in check.",
      "Castling, en passant and promotion are supported; pawns promote to a queen automatically.",
      "Checkmate wins. Stalemate, insufficient material, the 50-move rule and threefold repetition are draws.",
      "Bots: Scaredy Cat (800), Angry Cat (1000), Mr. Grumpers (1200), Catspurrov (1400) and the mysterious Mittens.",
      "Every move is analysed and rated; the badge appears in the HUD and move list.",
    ]),
    section("Desktop", [
      "Click a piece, then a highlighted square to move it.",
      "Arrow keys move the cursor; Enter or Space selects and places.",
      "H help, C cheats, I hint, U undo, R restart, N next level, B previous level.",
      "F flips the board, P pauses and Esc closes dialogs.",
    ]),
    section("Mobile", [
      "Tap a piece then a highlighted destination; tap again to deselect.",
      "The pad: arrows move the cursor, Select places, Hint marks the best move, Undo rewinds, Flip turns the board.",
      "Help, Cheats, Pause and Restart live in the top bar.",
    ]),
    section("Modes & cheats", [
      "Mode cycles Campaign, vs Bot (choose a cat) and 2 Players (hotseat).",
      "Cheats: hint, undo, skip a turn, remove an enemy piece, promote a pawn or freeze the bot.",
      "Progress and best move counts are saved automatically in gamespace.v2.chess.",
    ]),
  );
}

export const chessGame: GameDefinition = {
  meta: {
    id: "chess",
    name: "Chess",
    category: "board",
    catLabel: "Board",
    description:
      "Classic chess with cat-bot opponents, 100 handcrafted campaign levels, endless 101+, hints and 2-player hotseat.",
    modes: ["soloBot", "local", "room"],
    layouts: ["single", "hotseat"],
    maxPlayers: 2,
    hiddenInfo: false,
    hud: [
      { key: "turn", label: "TURN", initial: "WHITE" },
      { key: "status", label: "STATUS", initial: "White to move" },
      { key: "level", label: "LEVEL", initial: "1/100" },
      { key: "objective", label: "OBJECTIVE", initial: "Win the game" },
      { key: "eval", label: "EVAL", initial: "+0.0" },
      { key: "last", label: "LAST", initial: "\u2014" },
      { key: "best", label: "BEST", initial: "\u2014" },
      { key: "mode", label: "MODE", initial: "Campaign" },
    ],
    pad: {
      dpad: true,
      actions: [
        { id: "select", label: "Select", variant: "primary" },
        { id: "hint", label: "Hint", variant: "ghost" },
        { id: "undo", label: "Undo", variant: "ghost" },
        { id: "flip", label: "Flip", variant: "ghost" },
      ],
    },
  },
  create({ shell, room }) {
    return new ChessGame(shell, room);
  },
};
