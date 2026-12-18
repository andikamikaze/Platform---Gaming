import { h } from "../../app/dom";
import type { RoomContext } from "../../core/rooms/types";
import type { GameDefinition, GameInstance } from "../../engine/types";
import { cheatAction, cheatSection, cheatToggle, type CheatLevelNav } from "../../shell/CheatMenu";
import type { GameShell } from "../../shell/GameShell";
import type { OnlineReversiAction, OnlineReversiState } from "./online";
import { ReversiScene } from "./scene";

class ReversiGame implements GameInstance {
  readonly scenes: GameInstance["scenes"];
  private readonly shell: GameShell;
  private readonly scene: ReversiScene;

  constructor(shell: GameShell, room?: RoomContext) {
    this.shell = shell;
    this.scene = new ReversiScene(shell, {
      onHelp: () => this.help(),
      onCheats: () => this.cheats(),
    });
    if (room) {
      this.scene.session.enableOnline(room as RoomContext<OnlineReversiState, OnlineReversiAction>);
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
    if (this.scene.session.onlineMode) {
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
    this.shell.showCheats(() => ({
      note: "Cheat runs still unlock the next level but are not saved as best scores.",
      sections: [
        cheatSection("toggles", "Toggles", [
          cheatToggle("auto", "Auto-play your moves", this.scene.autoEnabled, () =>
            this.scene.toggleAutoCheat(),
          ),
          cheatToggle("hint", "Hint (mark the best move)", this.scene.hintEnabled, () =>
            this.scene.toggleHintCheat(),
          ),
        ]),
        cheatSection("actions", "Actions", [
          cheatAction("flip", "Flip a random AI disc", () => this.scene.flipCheat()),
          cheatAction("win", "Win instantly", () => this.scene.winCheat(), { variant: "primary" }),
        ]),
      ],
    }));
  }

  cheatLevels(): CheatLevelNav {
    return this.scene.cheatLevels();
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
      "You play black. Trap white discs in a straight line between two black discs to flip them.",
      "When neither side can move, the side with the most discs wins.",
    ]),
    section("Rules", [
      "A move is legal only when it flips at least one AI disc: white rings mark every legal cell.",
      "All trapped discs in all eight directions flip at once.",
      "If a side has no legal move its turn passes automatically.",
      "Corners are permanent and worth the most; the X-squares next to them are traps.",
      "Level objectives: win, win by N discs, or finish with N+ discs and win.",
    ]),
    section("Desktop", [
      "Click a ringed cell to place a disc.",
      "Arrow keys move the cursor; Enter or Space places a disc.",
      "H help, C cheats, D toggles AI skill, R restarts, N opens the next level after a win.",
      "P pauses and Esc closes dialogs.",
    ]),
    section("Mobile", [
      "Tap a ringed cell to place a disc.",
      "The pad: arrows move the cursor, Place drops a disc, Hint marks the best move, AI toggles difficulty.",
      "Help, Cheats and Pause live in the top bar.",
    ]),
    section("Campaign", [
      "Levels 1-100 are the handcrafted legacy campaign; 101+ is a deterministic endless generator.",
      "Progress and best margins are saved automatically in gamespace.v2.reversi.",
    ]),
  );
}

export const reversiGame: GameDefinition = {
  meta: {
    id: "reversi",
    name: "Reversi",
    category: "board",
    catLabel: "Board",
    description:
      "Trap AI discs between yours to flip them. Clear 100 handcrafted levels, then endless 101+.",
    modes: ["soloBot", "room"],
    layouts: ["single"],
    maxPlayers: 2,
    hiddenInfo: false,
    pixelArt: true,
    hud: [
      { key: "level", label: "LEVEL", initial: "1/100" },
      { key: "you", label: "YOU", initial: "2" },
      { key: "ai", label: "AI", initial: "2" },
      { key: "turn", label: "TURN", initial: "Your turn" },
      { key: "objective", label: "OBJECTIVE", initial: "Win the game." },
      { key: "best", label: "BEST", initial: "\u2014" },
      { key: "skill", label: "SKILL", initial: "Greedy" },
    ],
    pad: {
      dpad: true,
      actions: [
        { id: "place", label: "Place", variant: "primary" },
        { id: "hint", label: "Hint", variant: "ghost" },
        { id: "ai", label: "AI", variant: "ghost" },
      ],
    },
  },
  create({ shell, room }) {
    return new ReversiGame(shell, room);
  },
};
