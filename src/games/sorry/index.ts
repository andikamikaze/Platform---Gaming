import { h } from "../../app/dom";
import type { RoomContext } from "../../core/rooms/types";
import type { GameDefinition, GameInstance } from "../../engine/types";
import { cheatAction, cheatSection } from "../../shell/CheatMenu";
import type { GameShell } from "../../shell/GameShell";
import type { SorryCard } from "./logic";
import type { OnlineSorryAction } from "./online";
import { SorryOnline } from "./online-controller";
import { SorryScene } from "./scene";
import type { SorryState } from "./session";

class SorryGame implements GameInstance {
  readonly scenes: GameInstance["scenes"];
  private readonly shell: GameShell;
  private readonly scene: SorryScene;
  private readonly online: SorryOnline | null;

  constructor(shell: GameShell, room?: RoomContext) {
    this.shell = shell;
    this.scene = new SorryScene(shell, {
      onHelp: () => this.help(),
      onCheats: () => this.cheats(),
    });
    this.online = room
      ? new SorryOnline(room as RoomContext<SorryState, OnlineSorryAction>, this.scene.session)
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

    this.shell.showCheats(() => {
      const forced = scene.forcedCard;
      const armed = (card: SorryCard): boolean =>
        forced !== null &&
        forced.t === card.t &&
        (card.t !== "n" || (forced.t === "n" && forced.v === card.v));

      const cardAction = (id: string, label: string, card: SorryCard) =>
        cheatAction(id, armed(card) ? `${label} (armed)` : label, () => scene.armCard(card));
      const boardAction = (id: string, label: string, run: () => void) =>
        cheatAction(id, label, () => {
          run();
          if (scene.over) this.shell.hideDialog("cheats");
        });

      return {
        note: "Offline only. Assisted wins still unlock the next level but are not saved as best scores.",
        sections: [
          cheatSection("cards", "Next card", [
            cardAction("move1", "Next card: Move 1", { t: "n", v: 1 }),
            cardAction("move2", "Next card: Move 2", { t: "n", v: 2 }),
            cardAction("move3", "Next card: Move 3", { t: "n", v: 3 }),
            cardAction("move4", "Next card: Move 4", { t: "n", v: 4 }),
            cardAction("swipe", "Next card: Swipe", { t: "swipe" }),
            cardAction("sorry", "Next card: Sorry", { t: "sorry" }),
            cardAction("split", "Next card: Split", { t: "split" }),
          ]),
          cheatSection("board", "Board", [
            boardAction("pawn1", "Pawn 1 \u2192 Home", () => scene.warpHome(0)),
            boardAction("pawn2", "Pawn 2 \u2192 Home", () => scene.warpHome(1)),
            boardAction("pawn3", "Pawn 3 \u2192 Home", () => scene.warpHome(2)),
            boardAction("reset", "Reset Blue", () => scene.resetFoe()),
            boardAction("skip", "Skip Blue turn", () => scene.skipFoe()),
          ]),
          cheatSection("level", "Level", [
            cheatAction("next-level", "Next level", () => {
              this.shell.hideDialog("cheats");
              scene.nextLevel();
            }),
            cheatAction("instant-win", "Instant win", () => {
              this.shell.hideDialog("cheats");
              scene.winInstantly();
            }),
          ]),
        ],
      };
    });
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
      "Race all three of your pawns from the pen to the HOME flag before any rival does.",
      "The campaign has 100 handcrafted setups, then endless 101+ setups. A win unlocks the next level.",
    ]),
    section("Cards", [
      "Move 1-4: advance one pawn that many steps. From the pen, step 1 enters the track.",
      "Swipe: swap your track pawn with the nearest foe pawn on the track.",
      "Sorry: send one foe pawn on the board back to its pen.",
      "Split: share 4 steps as 1+3 or 2+2, possibly on the same pawn.",
    ]),
    section("Movement", [
      "Only the matching colour gate leads into your HOME branch.",
      "You must land exactly on the flag; extra steps bounce you back.",
      "A card with no legal target is discarded automatically.",
    ]),
    section("Desktop", [
      "Space draws or plays the card; 1-3 picks a pawn; Z/X picks 1+3 or 2+2.",
      "I hints, H help, C cheats, R restart, N next level, P pauses, Esc closes dialogs.",
    ]),
    section("Mobile", [
      "Tap the card panel to draw or play, then tap a glowing pawn.",
      "The pad has Draw, P1-P3, 1+3, 2+2 and Hint.",
      "Help, Cheats, Pause and Restart live in the top bar.",
    ]),
    section("Progress & cheats", [
      "Unlocks and best card counts are saved in gamespace.v2.sorry.",
      "Cheats can force your next card, warp pawns home, reset or skip Blue, or win instantly.",
    ]),
  );
}

export const sorryGame: GameDefinition = {
  meta: {
    id: "sorry",
    name: "Sorry",
    category: "board",
    catLabel: "Board",
    description:
      "Draw cards to race 3 pawns home: move, swap, kill, split. 100 campaign levels vs the bot, then endless.",
    modes: ["soloBot", "room"],
    layouts: ["single"],
    maxPlayers: 4,
    hiddenInfo: false,
    pixelArt: true,
    hud: [
      { key: "turn", label: "TURN", initial: "RED" },
      { key: "you", label: "YOU", initial: "RED" },
      { key: "home", label: "HOME", initial: "0/3" },
      { key: "foe", label: "FOE", initial: "0/3" },
      { key: "cards", label: "CARDS", initial: "0" },
      { key: "level", label: "LEVEL", initial: "1/100" },
      { key: "best", label: "BEST", initial: "\u2014" },
      { key: "status", label: "STATUS", initial: "Draw" },
    ],
    pad: {
      dpad: false,
      actions: [
        { id: "draw", label: "Draw", variant: "primary" },
        { id: "pawn1", label: "P1" },
        { id: "pawn2", label: "P2" },
        { id: "pawn3", label: "P3" },
        { id: "split13", label: "1+3", variant: "ghost" },
        { id: "split22", label: "2+2", variant: "ghost" },
        { id: "hint", label: "Hint", variant: "ghost" },
      ],
    },
  },
  create({ shell, room }) {
    return new SorryGame(shell, room);
  },
};
