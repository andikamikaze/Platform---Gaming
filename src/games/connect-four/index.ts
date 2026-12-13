import { h } from "../../app/dom";
import type { RoomContext } from "../../core/rooms/types";
import type { GameDefinition, GameInstance } from "../../engine/types";
import type { GameShell } from "../../shell/GameShell";
import type { OnlineConnectAction, OnlineConnectState } from "./online";
import { ConnectFourScene } from "./scene";

class ConnectFourGame implements GameInstance {
  readonly scenes: GameInstance["scenes"];
  private readonly shell: GameShell;
  private readonly scene: ConnectFourScene;

  constructor(shell: GameShell, room?: RoomContext) {
    this.shell = shell;
    this.scene = new ConnectFourScene(shell, {
      onHelp: () => this.help(),
      onCheats: () => this.cheats(),
    });
    if (room) {
      this.scene.session.enableOnline(room as RoomContext<OnlineConnectState, OnlineConnectAction>);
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
    this.shell.showDialog("cheats", {
      title: "Cheats",
      body: h("p", {
        class: "shell-cheat-note",
        text: "Offline games only. Cheat wins still unlock levels, but do not count toward the best streak.",
      }),
      actions: [
        {
          label: `Weak AI (random moves): ${scene.weakEnabled ? "ON" : "OFF"}`,
          close: false,
          onClick: () => {
            scene.toggleWeakCheat();
            this.cheats();
          },
        },
        {
          label: `Threat scanner (win in 1-3): ${scene.threatsEnabled ? "ON" : "OFF"}`,
          close: false,
          onClick: () => {
            scene.toggleThreatsCheat();
            this.cheats();
          },
        },
        {
          label: `Best move hint (auto): ${scene.hintEnabled ? "ON" : "OFF"}`,
          close: false,
          onClick: () => {
            scene.toggleHintCheat();
            this.cheats();
          },
        },
        {
          label: `Skip AI turn (once): ${scene.skipArmed ? "ARMED" : "ARM"}`,
          close: false,
          onClick: () => {
            scene.toggleSkipCheat();
            this.cheats();
          },
        },
        {
          label: `AI strength: ${scene.aiStrength}`,
          close: false,
          onClick: () => {
            scene.toggleDifficultyCheat();
            this.cheats();
          },
        },
        { label: "Undo my last move", onClick: () => scene.undoCheat() },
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
    section("Desktop", [
      "Click a column to drop your disc.",
      "Keys 1-7 drop directly into a column.",
      "Left/Right aim, Enter/Space/Down drops.",
      "H help, C cheats, I hint, P pause, R restart, Esc closes dialogs.",
    ]),
    section("Mobile", [
      "Tap a column to drop a disc; the board keeps a 7x6 grid on any screen.",
      "The pad has Left/Right, Drop and Hint; Help, Cheats, Pause and Restart live in the top bar.",
    ]),
    section("Rules", [
      "Connect four of your discs horizontally, vertically or diagonally to win.",
      "The board is 7 columns x 6 rows; a full board with no winner is a draw.",
      "You play Red and move first in this build; the AI plays Blue.",
      "Campaign: 100 handcrafted levels, then endless 101+ generated setups. Win to unlock the next level.",
      "Threat rings mark a forced win in 1-3 drops: amber = AI, green = you.",
    ]),
  );
}

export const connectFourGame: GameDefinition = {
  meta: {
    id: "connect-four",
    name: "Connect Four",
    category: "board",
    catLabel: "Board",
    description:
      "Drop discs and connect four in a row before the AI does. 100 handcrafted levels, then endless 101+.",
    modes: ["soloBot", "room"],
    layouts: ["single"],
    maxPlayers: 2,
    hiddenInfo: false,
    hud: [
      { key: "turn", label: "TURN", initial: "RED" },
      { key: "status", label: "STATUS", initial: "Your turn" },
      { key: "you", label: "YOU", initial: "You: Red" },
      { key: "level", label: "LEVEL", initial: "1/100" },
      { key: "score", label: "SCORE", initial: "0W \u00b7 0L \u00b7 0D" },
      { key: "best", label: "BEST", initial: "\u2014" },
      { key: "mode", label: "MODE", initial: "AI Hard" },
    ],
    pad: {
      dpad: true,
      actions: [
        { id: "drop", label: "Drop", variant: "primary" },
        { id: "hint", label: "Hint", variant: "ghost" },
      ],
    },
  },
  create({ shell, room }) {
    return new ConnectFourGame(shell, room);
  },
};
