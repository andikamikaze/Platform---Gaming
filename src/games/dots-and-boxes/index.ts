import { h } from "../../app/dom";
import type { RoomContext } from "../../core/rooms/types";
import type { GameDefinition, GameInstance } from "../../engine/types";
import { cheatAction, cheatSection, cheatToggle, type CheatLevelNav } from "../../shell/CheatMenu";
import type { GameShell } from "../../shell/GameShell";
import type { OnlineDotsAction, OnlineDotsState } from "./online";
import { DotsAndBoxesScene } from "./scene";

class DotsAndBoxesGame implements GameInstance {
  readonly scenes: GameInstance["scenes"];
  private readonly shell: GameShell;
  private readonly scene: DotsAndBoxesScene;

  constructor(shell: GameShell, room?: RoomContext) {
    this.shell = shell;
    this.scene = new DotsAndBoxesScene(shell, {
      onHelp: () => this.help(),
      onCheats: () => this.cheats(),
    });
    if (room) {
      this.scene.session.enableOnline(room as RoomContext<OnlineDotsState, OnlineDotsAction>);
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
    const scene = this.scene;
    this.shell.showCheats(() => ({
      note: "Cheats are for practice. They are AI-mode only and are noted on the result screen.",
      sections: [
        cheatSection("actions", "Actions", [
          cheatAction("best", "Best move", () => {
            this.shell.hideDialog("cheats");
            scene.hintCheat();
          }),
          cheatAction("claim", "Auto-claim boxes", () => {
            this.shell.hideDialog("cheats");
            scene.autoClaimCheat();
          }),
          cheatAction("undo", "Undo move", () => {
            this.shell.hideDialog("cheats");
            scene.undoCheat();
          }),
          cheatAction("skip", "Skip bot turn", () => {
            this.shell.hideDialog("cheats");
            scene.skipBotCheat();
          }),
        ]),
        cheatSection("toggles", "Toggles", [
          cheatToggle("dumb", "Random bot", scene.dumbEnabled, () => scene.toggleDumbCheat()),
          cheatToggle("counts", "Side counts", scene.countsEnabled, () => scene.toggleCountsCheat()),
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
    section("Rules", [
      "Draw lines between neighbouring dots. Complete the 4th side of a box to claim it and score a point.",
      "Claiming a box grants another turn; otherwise the turn passes to the bot.",
      "Meet the level objective to clear it: win the round, win by a margin, or score a minimum number of boxes.",
      "Levels 1-100 are the handcrafted legacy campaign; 101+ are deterministic endless positions.",
    ]),
    section("Desktop", [
      "Click an edge to draw it, or aim with the arrow keys / WASD and press Enter or Space.",
      "H help \u00b7 C cheats \u00b7 P pause \u00b7 R restart \u00b7 N next \u00b7 U undo \u00b7 Esc close",
    ]),
    section("Mobile", [
      "Tap an edge directly, or use the pad: the D-pad aims and OK draws.",
      "Hint, Help, Cheats, Pause, Restart and Exit sit in the top bar and the pad.",
    ]),
    section("Campaign", [
      "Clear a level to unlock the next one; progress and your best score are saved in gamespace.v2.dots-and-boxes.",
      "The bot gets sharper each level: its random-move rate drops from 95% at level 1 to 1% at level 100.",
    ]),
  );
}

export const dotsAndBoxesGame: GameDefinition = {
  meta: {
    id: "dots-and-boxes",
    name: "Dots and Boxes",
    category: "board",
    catLabel: "Board",
    description:
      "Draw lines, close boxes and outscore the bot. 100 handcrafted campaign levels, endless 101+.",
    modes: ["soloBot", "room"],
    layouts: ["single"],
    maxPlayers: 2,
    hiddenInfo: false,
    pixelArt: true,
    hud: [
      { key: "level", label: "LEVEL", initial: "1 / 100" },
      { key: "turn", label: "TURN", initial: "You" },
      { key: "status", label: "STATUS", initial: "Ready" },
      { key: "you", label: "YOU", initial: "0" },
      { key: "bot", label: "BOT", initial: "0" },
      { key: "left", label: "LEFT", initial: "16" },
      { key: "goal", label: "GOAL", initial: "Win" },
      { key: "mode", label: "MODE", initial: "Campaign" },
      { key: "best", label: "BEST", initial: "0" },
    ],
    pad: {
      dpad: true,
      actions: [
        { id: "ok", label: "OK", variant: "primary" },
        { id: "hint", label: "Hint", variant: "ghost" },
      ],
    },
  },
  create({ shell, room }) {
    return new DotsAndBoxesGame(shell, room);
  },
};
