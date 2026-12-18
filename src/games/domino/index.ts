import { h } from "../../app/dom";
import type { RoomContext } from "../../core/rooms/types";
import type { GameDefinition, GameInstance } from "../../engine/types";
import { cheatAction, cheatSection, cheatToggle, type CheatLevelNav } from "../../shell/CheatMenu";
import type { GameShell } from "../../shell/GameShell";
import { DominoOnline } from "./online-controller";
import type { OnlineDominoAction } from "./online";
import type { DominoRound } from "./logic";
import { DominoScene } from "./scene";

class DominoGame implements GameInstance {
  readonly scenes: GameInstance["scenes"];
  private readonly shell: GameShell;
  private readonly scene: DominoScene;
  private readonly online: DominoOnline | null;

  constructor(shell: GameShell, room?: RoomContext) {
    this.shell = shell;
    this.scene = new DominoScene(shell, {
      onHelp: () => this.help(),
      onCheats: () => this.cheats(),
    });
    this.online = room
      ? new DominoOnline(room as RoomContext<DominoRound, OnlineDominoAction>, this.scene.session)
      : null;
    this.scenes = [this.scene];
  }

  startRoom(): void {
    this.scene.session.startOnlineRound();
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
    if (scene.session.onlineMode) {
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
      note: "Offline games only. Cheat wins still unlock levels, but do not count toward best scores.",
      sections: [
        cheatSection("toggles", "Toggles", [
          cheatToggle("reveal", "Reveal opponent hand", scene.revealEnabled, () => scene.toggleRevealCheat()),
          cheatToggle("peek", "Peek boneyard", scene.peekEnabled, () => scene.togglePeekCheat()),
          cheatToggle("hint", "Best-move hint", scene.hintEnabled, () => scene.toggleHintCheat()),
        ]),
        cheatSection("actions", "Actions", [
          cheatAction("undo", scene.canUndo ? "Undo last move" : "Undo last move (none)", () => {
            this.shell.hideDialog("cheats");
            scene.undoCheat();
          }),
          cheatAction("skip", scene.canSkipBot ? "Skip bot turn" : "Skip bot turn (bot idle)", () => {
            this.shell.hideDialog("cheats");
            scene.skipBotCheat();
          }),
          cheatAction(
            "points",
            scene.canAddPoints ? "+25 points (All Fives)" : "+25 points (All Fives only)",
            () => {
              this.shell.hideDialog("cheats");
              scene.addPointsCheat();
            },
          ),
          cheatAction(
            "win",
            "Win this round",
            () => {
              this.shell.hideDialog("cheats");
              scene.winRoundCheat();
            },
            { variant: "primary" },
          ),
        ]),
      ],
    }));
  }

  cheatLevels(): CheatLevelNav {
    return this.scene.cheatLevels();
  }

  destroy(): void {
    this.online?.destroy();
  }
}

function helpBody(): HTMLElement {
  const section = (title: string, items: string[]): HTMLElement =>
    h("div", {}, h("h3", { text: title }), h("ul", {}, items.map((item) => h("li", { text: item }))));

  return h(
    "div",
    {},
    section("Goal", [
      "Match a tile to either open end of the chain and empty your hand first.",
      "If the board locks, the player with the lower remaining pip total wins the round.",
    ]),
    section("Rules", [
      "Draw: pull tiles from the boneyard until one fits, then play it or pass.",
      "Block: there is no boneyard - pass when you cannot move.",
      "All Fives: when the open ends sum to a multiple of 5 you score that many pips; first to 100 wins.",
      "The opening player may play any tile; afterwards both ends are open.",
      "Campaign objectives add pressure: win the round, win by a pip margin or score enough points in one round.",
    ]),
    section("Desktop", [
      "Click a tile in your hand to play it; if it fits both ends, pick the highlighted left/right end.",
      "Left/Right cycle legal tiles, Enter/Space plays, L and E pick the left/right end.",
      "D draws from the boneyard, K passes, I hints, U undoes, M opens the mode menu.",
      "H help, C cheats, P pause, R restart, Esc deselects or closes dialogs.",
    ]),
    section("Mobile", [
      "Tap a tile, then tap a lit end marker when the tile fits both sides.",
      "The pad has Left/Right, Play, Draw, Pass, Hint and Mode.",
      "Help, Cheats and Pause live in the top bar.",
    ]),
    section("Campaign", [
      "Levels 1-100 are the handcrafted legacy campaign; 101+ is the deterministic endless generator.",
      "Progress, records and best scores are saved automatically in gamespace.v2.domino.",
      "2-player pass-and-play is available from Mode: hands stay hidden behind the pass-device shield.",
    ]),
  );
}

export const dominoGame: GameDefinition = {
  meta: {
    id: "domino",
    name: "Domino",
    category: "board",
    catLabel: "Board",
    pixelArt: true,
    description:
      "Draw, Block or All Fives domino against the bot. Clear 100 handcrafted levels, then endless 101+.",
    modes: ["soloBot", "local", "room"],
    layouts: ["single"],
    maxPlayers: 2,
    hiddenInfo: true,
    hud: [
      { key: "level", label: "LEVEL", initial: "1/100" },
      { key: "mode", label: "MODE", initial: "Draw" },
      { key: "turn", label: "TURN", initial: "You" },
      { key: "score", label: "SCORE", initial: "You 0 \u00b7 Bot 0" },
      { key: "best", label: "BEST", initial: "\u2014" },
      { key: "yard", label: "YARD", initial: "14" },
      { key: "chain", label: "CHAIN", initial: "0" },
      { key: "hand", label: "HAND", initial: "7" },
    ],
    pad: {
      dpad: true,
      actions: [
        { id: "play", label: "Play", variant: "primary" },
        { id: "draw", label: "Draw", variant: "ghost" },
        { id: "pass", label: "Pass", variant: "ghost" },
        { id: "hint", label: "Hint", variant: "ghost" },
        { id: "mode", label: "Mode", variant: "ghost" },
      ],
    },
  },
  create({ shell, room }) {
    return new DominoGame(shell, room);
  },
};
