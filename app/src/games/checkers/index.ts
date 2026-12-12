import { h } from "../../app/dom";
import type { RoomContext } from "../../core/rooms/types";
import type { GameDefinition, GameInstance } from "../../engine/types";
import type { GameShell } from "../../shell/GameShell";
import type { OnlineCheckersAction, OnlineCheckersState } from "./online";
import { CheckersScene } from "./scene";

class CheckersGame implements GameInstance {
  readonly scenes: GameInstance["scenes"];
  private readonly shell: GameShell;
  private readonly scene: CheckersScene;

  constructor(shell: GameShell, room?: RoomContext) {
    this.shell = shell;
    this.scene = new CheckersScene(shell, {
      onHelp: () => this.help(),
      onCheats: () => this.cheats(),
    });
    if (room) {
      this.scene.session.enableOnline(room as RoomContext<OnlineCheckersState, OnlineCheckersAction>);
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
        toggle("Remove enemy piece", scene.removeEnabled, () => scene.toggleCheat("remove")),
        toggle("Free movement", scene.freeEnabled, () => scene.toggleCheat("free")),
        toggle("Extra turn", scene.extraEnabled, () => scene.toggleCheat("extra")),
        { label: "Crown my army", onClick: () => scene.crownCheat() },
        { label: "Win instantly", variant: "primary", onClick: () => scene.winCheat() },
        { label: "Undo my last move", onClick: () => scene.undoCheat() },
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
      "You play Red against the bot: capture every Black piece or leave Black with no legal move.",
      "The campaign has 100 handcrafted levels, then endless 101+ setups. Win a level to unlock the next.",
    ]),
    section("Rules", [
      "Red moves up the board, Black moves down; men move one square diagonally forward.",
      "Jumps are mandatory: hop an adjacent enemy piece into the empty square beyond it.",
      "Multi-jumps chain: keep hopping while another jump is available.",
      "Reach the far row to crown a King, which moves and jumps in all four directions.",
      "A side with no legal move loses; 80 moves without a capture is a draw.",
      "Level objectives: win, or capture a set number of pieces.",
    ]),
    section("Desktop", [
      "Click a piece, then a highlighted square to move it.",
      "Arrow keys move the cursor; Enter or Space selects and places.",
      "H help, C cheats, I hint, U undo, R restart, N next level, B previous level.",
      "P pauses; Esc closes dialogs.",
    ]),
    section("Mobile", [
      "Tap a piece then a highlighted destination; a forced multi-jump continues automatically.",
      "The pad: arrows move the cursor, Select places, Hint marks the best move, Undo rewinds.",
      "Help, Cheats, Pause and Restart live in the top bar.",
    ]),
    section("Modes & cheats", [
      "Mode cycles Campaign, vs Bot (Elo 800-2400) and 2 Players (hotseat).",
      "Cheats: remove an enemy piece, free movement, extra turn, crown your army, instant win.",
      "Progress and best scores are saved automatically in gamespace.v2.checkers.",
    ]),
  );
}

export const checkersGame: GameDefinition = {
  meta: {
    id: "checkers",
    name: "Checkers",
    category: "board",
    catLabel: "Board",
    description:
      "American checkers with forced jumps and king chains. 100 handcrafted levels, endless 101+, Elo bots and 2-player hotseat.",
    modes: ["soloBot", "local", "room"],
    layouts: ["single", "hotseat"],
    maxPlayers: 2,
    hiddenInfo: false,
    hud: [
      { key: "turn", label: "TURN", initial: "RED" },
      { key: "status", label: "STATUS", initial: "Red to move" },
      { key: "captured", label: "CAPTURED", initial: "R 0 \u00b7 B 0" },
      { key: "level", label: "LEVEL", initial: "1/100" },
      { key: "objective", label: "OBJECTIVE", initial: "Win the game" },
      { key: "best", label: "BEST", initial: "\u2014" },
      { key: "mode", label: "MODE", initial: "Campaign" },
    ],
    pad: {
      dpad: true,
      actions: [
        { id: "select", label: "Select", variant: "primary" },
        { id: "hint", label: "Hint", variant: "ghost" },
        { id: "undo", label: "Undo", variant: "ghost" },
      ],
    },
  },
  create({ shell, room }) {
    return new CheckersGame(shell, room);
  },
};
