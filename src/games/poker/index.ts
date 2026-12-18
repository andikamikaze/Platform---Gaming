import { h } from "../../app/dom";
import type { RoomContext } from "../../core/rooms/types";
import type { GameDefinition, GameInstance } from "../../engine/types";
import { cheatAction, cheatSection, cheatToggle, type CheatLevelNav } from "../../shell/CheatMenu";
import type { GameShell } from "../../shell/GameShell";
import type { PokerState } from "./logic";
import type { OnlinePokerAction } from "./online";
import { PokerOnline } from "./online-controller";
import { PokerScene } from "./scene";

class PokerGame implements GameInstance {
  readonly scenes: GameInstance["scenes"];
  private readonly shell: GameShell;
  private readonly scene: PokerScene;
  private readonly online: PokerOnline | null;

  constructor(shell: GameShell, room?: RoomContext) {
    this.shell = shell;
    this.scene = new PokerScene(shell, {
      onHelp: () => this.help(),
      onCheats: () => this.cheats(),
    });
    this.online = room
      ? new PokerOnline(room as RoomContext<PokerState, OnlinePokerAction>, this.scene.session)
      : null;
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
      note: "Offline only. Using a cheat stops best-level recording for this run.",
      sections: [
        cheatSection("toggles", "Toggles", [
          cheatToggle("peek", "X-ray vision", scene.peekEnabled, () => {
            scene.togglePeekCheat();
          }),
          cheatToggle("timid", "Timid bots", scene.timidEnabled, () => {
            scene.toggleTimidCheat();
          }),
          cheatToggle("turbo", "Turbo", scene.turboEnabled, () => {
            scene.toggleTurboCheat();
          }),
        ]),
        cheatSection("actions", "Actions", [
          cheatAction("rig", "Rig next deal (royal flush)", () => {
            this.shell.hideDialog("cheats");
            scene.armRigCheat();
          }),
          cheatAction("chips", "+1,000 chips", () => {
            this.shell.hideDialog("cheats");
            scene.addChipsCheat();
          }),
          cheatAction("fold", "Force bots to fold", () => {
            this.shell.hideDialog("cheats");
            scene.forceFoldCheat();
          }),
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
      "Win pots with the best hand at showdown, or by making everyone else fold.",
      "Campaign: clear 100 handcrafted table scenarios by busting every rival. Level 101+ is endless.",
      "Every scenario is fair: your stack is at least 50 big blinds and never smaller than any rival's.",
    ]),
    section("A hand in 4 steps", [
      "1 - Deal: you get 2 private cards; two players post blinds (forced bets).",
      "2 - Bet: Fold, Check/Call, Raise (slider sets the amount) or All-in.",
      "3 - Shared cards: Flop (3), Turn (1), River (1), with betting after each.",
      "4 - Showdown: best 5-card hand from your 2 + the 5 shared cards wins. All-in players only contest chips they could match (side pots).",
    ]),
    section("Hand rankings (strong to weak)", [
      "Royal Flush - A K Q J 10, same suit",
      "Straight Flush - 5 in a row, same suit",
      "Four of a Kind - 4 same rank",
      "Full House - 3 + 2 of a kind",
      "Flush - 5 same suit",
      "Straight - 5 in a row",
      "Three of a Kind - 3 same rank",
      "Two Pair - 2 + 2 same rank",
      "Pair - 2 same rank",
      "High Card - nothing above",
    ]),
    section("Desktop", [
      "F fold, Q check/call, B bet/raise, A all-in, N next hand.",
      "Left/Right or mouse wheel adjusts the raise amount; drag the slider too.",
      "H help, C cheats, P pause, R restart, Esc closes dialogs.",
    ]),
    section("Mobile", [
      "Tap the table buttons, or use the pad: Fold, Call, Raise, All-in and Next.",
      "Drag the raise slider to size your bet; Mini/Half/Pot/Max jump to presets.",
      "Help, Cheats and Pause live in the top bar.",
    ]),
    section("Tips", [
      "Follow the hint under your cards - it grades your hand and suggests an action.",
      "Play weak hands cheaply and strong hands aggressively; that alone beats most bots.",
      "The button (D) rotates every hand; in heads-up the button posts the small blind.",
    ]),
  );
}

export const pokerGame: GameDefinition = {
  meta: {
    id: "poker",
    name: "Poker",
    category: "cards",
    catLabel: "Cards",
    pixelArt: true,
    description:
      "Texas Hold'em campaign against bots. Clear 100 handcrafted table scenarios, then endless 101+.",
    modes: ["soloBot", "room"],
    layouts: ["single"],
    maxPlayers: 4,
    hiddenInfo: true,
    hud: [
      { key: "level", label: "LEVEL", initial: "1/100" },
      { key: "blinds", label: "BLINDS", initial: "10/20" },
      { key: "hand", label: "HAND", initial: "0" },
      { key: "chips", label: "CHIPS", initial: "1400" },
      { key: "pot", label: "POT", initial: "0" },
      { key: "best", label: "BEST", initial: "1" },
    ],
    pad: {
      dpad: false,
      actions: [
        { id: "fold", label: "Fold", variant: "ghost" },
        { id: "call", label: "Call", variant: "primary" },
        { id: "raise", label: "Raise", variant: "ghost" },
        { id: "allin", label: "All-in", variant: "ghost" },
        { id: "next", label: "Next", variant: "ghost" },
      ],
    },
  },
  create({ shell, room }) {
    return new PokerGame(shell, room);
  },
};
