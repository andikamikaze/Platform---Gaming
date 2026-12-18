import { h } from "../../app/dom";
import type { RoomContext } from "../../core/rooms/types";
import type { GameDefinition, GameInstance } from "../../engine/types";
import { cheatAction, cheatSection, cheatToggle, type CheatLevelNav } from "../../shell/CheatMenu";
import type { GameShell } from "../../shell/GameShell";
import type { OnlineLudoAction, OnlineLudoState } from "./online";
import { LudoScene } from "./scene";

class LudoGame implements GameInstance {
  readonly scenes: GameInstance["scenes"];
  private readonly shell: GameShell;
  private readonly scene: LudoScene;

  constructor(shell: GameShell, room?: RoomContext) {
    this.shell = shell;
    this.scene = new LudoScene(shell, {
      onHelp: () => this.help(),
      onCheats: () => this.cheats(),
    });
    if (room) {
      this.scene.session.enableOnline(room as RoomContext<OnlineLudoState, OnlineLudoAction>);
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
      note: "Offline only \u00b7 you are Red. Assisted runs still clear the level but are not saved as best scores.",
      sections: [
        cheatSection("toggles", "Toggles", [
          cheatToggle("shield", "Shield", scene.shieldEnabled, () => scene.toggleShield()),
        ]),
        cheatSection(
          "dice",
          "Forced dice",
          [1, 2, 3, 4, 5, 6].map((value) =>
            cheatAction(
              `dice-${value}`,
              scene.forcedDice === value ? `Next roll: ${value} (armed)` : `Force next roll: ${value}`,
              () => scene.armDice(value),
            ),
          ),
        ),
        cheatSection("actions", "Actions", [
          cheatAction("release", "Release all pawns", () => scene.releaseAll()),
          cheatAction("warp", "Warp a pawn home", () => scene.warpHome()),
          cheatAction("banish", "Send foes to the yard", () => scene.banishFoes()),
          cheatAction("win", "Win instantly", () => scene.winInstantly(), { variant: "primary" }),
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
      "Race all four of your pawns around the track and into your home triangle.",
      "The campaign has 100 handcrafted scenarios, then endless 101+ scenarios. Clear a level to unlock the next.",
    ]),
    section("Rules", [
      "Roll a 6 to leave the yard; reach home with an exact roll.",
      "Land on a foe to send it back to its yard \u2014 star cells are safe.",
      "A 6 or a capture grants another roll; three 6s in a row forfeits the turn.",
      "Some scenarios ask for a number of pawns home or captures instead of a full win.",
    ]),
    section("Desktop", [
      "Space rolls the die; 1-4 picks a pawn to move.",
      "Left/Right (or Up/Down) cycles movable pawns; H help, C cheats, I hint, R restart.",
      "P pauses; Esc closes dialogs.",
    ]),
    section("Mobile", [
      "Tap the die to roll, then tap a glowing pawn to move it.",
      "The pad: arrows cycle pawns, Roll rolls, Move plays the selected pawn, Hint marks the best pawn.",
      "Help, Cheats, Pause and Restart live in the top bar.",
    ]),
    section("Progress & cheats", [
      "Wins, unlocks and your best level are saved in gamespace.v2.ludo.",
      "Cheats: shield, forced dice, release all, warp home, banish foes and instant win.",
    ]),
  );
}

export const ludoGame: GameDefinition = {
  meta: {
    id: "ludo",
    name: "Ludo",
    category: "board",
    catLabel: "Board",
    description:
      "Race 4 pawns home through 100 handcrafted campaign scenarios vs AI, then endless 101+ scenarios.",
    modes: ["soloBot", "room"],
    layouts: ["single"],
    maxPlayers: 4,
    hiddenInfo: false,
    pixelArt: true,
    hud: [
      { key: "turn", label: "TURN", initial: "RED" },
      { key: "status", label: "STATUS", initial: "Your turn" },
      { key: "level", label: "LEVEL", initial: "1/100" },
      { key: "objective", label: "OBJECTIVE", initial: "Win the match" },
      { key: "you", label: "YOU", initial: "0/4 \u00b7 0 caps" },
      { key: "ai", label: "BLUE", initial: "0/4 \u00b7 0 caps" },
      { key: "best", label: "BEST", initial: "\u2014" },
      { key: "mode", label: "MODE", initial: "Campaign" },
    ],
    pad: {
      dpad: true,
      actions: [
        { id: "roll", label: "Roll", variant: "primary" },
        { id: "move", label: "Move" },
        { id: "hint", label: "Hint", variant: "ghost" },
      ],
    },
  },
  create({ shell, room }) {
    return new LudoGame(shell, room);
  },
};
