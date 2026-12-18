import { h } from "../../app/dom";
import type { GameDefinition, GameInstance } from "../../engine/types";
import { cheatAction, cheatSection, cheatToggle } from "../../shell/CheatMenu";
import type { GameShell } from "../../shell/GameShell";
import { TicketRideScene } from "./scene";

class TicketRideGame implements GameInstance {
  readonly scenes: GameInstance["scenes"];
  private readonly shell: GameShell;
  private readonly scene: TicketRideScene;

  constructor(shell: GameShell) {
    this.shell = shell;
    this.scene = new TicketRideScene(shell, {
      onHelp: () => this.help(),
      onCheats: () => this.cheats(),
    });
    this.scenes = [this.scene];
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

  menu() {
    const setup = (kind: "vsBot" | "pass", seats: number) => () => {
      this.scene.setupGame(kind, seats);
    };
    return {
      eyebrow: "Board",
      title: "Ticket to Ride",
      tagline: "Collect train cards, claim colourful routes across North America, and complete secret destination tickets for the high score!",
      badges: ["VS Bot", "Pass & Play"],
      actions: [
        { id: "vsbot2", label: "VS Bot", hint: "You vs 1 bot", primary: true, onSelect: setup("vsBot", 2) },
        { id: "vsbot4", label: "VS Bot - 4 seats", hint: "You vs 3 bots", onSelect: setup("vsBot", 4) },
        { id: "pass2", label: "Pass & Play - 2 players", hint: "Share this device", onSelect: setup("pass", 2) },
        { id: "pass4", label: "Pass & Play - 4 players", hint: "Share this device", onSelect: setup("pass", 4) },
        { id: "help", label: "How to play", keepOpen: true, onSelect: () => this.help() },
      ],
    };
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
    this.shell.showCheats(() => ({
      note: "Offline only. Assisted runs are just for practice.",
      sections: [
        cheatSection("cards", "Cards", [
          cheatToggle("loco", "Next blind draw is a locomotive", scene.session.forceLocoDraw, () => {
            scene.session.forceLocoDraw = !scene.session.forceLocoDraw;
            scene.session.cheated = true;
          }),
          cheatAction("hand", "Add a locomotive to your hand", () => {
            const me = scene.session.seats[0];
            if (me) me.hand.loco += 1;
            scene.session.cheated = true;
            this.shell.refreshCheats();
          }),
        ]),
      ],
    }));
  }

  destroy(): void {
    /* Scene timers are owned by the Phaser scene lifecycle. */
  }
}

function helpBody(): HTMLElement {
  const section = (title: string, items: string[]): HTMLElement =>
    h("div", {}, h("h3", { text: title }), h("ul", {}, items.map((item) => h("li", { text: item }))));

  return h(
    "div",
    {},
    section("Goal", [
      "Score the most points by claiming routes, completing secret Destination Tickets, and building the Longest Continuous Path (+10).",
    ]),
    section("Each turn - pick exactly one action", [
      "Draw train cards: take 2 cards (deck or face-up row). A face-up locomotive counts as your whole turn.",
      "Claim a route: spend cards matching its colour and length (grey routes take any one colour; locomotives are wild).",
      "Draw tickets: take 3 Destination Tickets and keep at least 1. Completed tickets pay their points; failed ones cost them.",
    ]),
    section("Routes and scoring", [
      "Route points: length 1/2/3/4/5/6 = 1/2/4/7/10/15 points. In 2-3 player games only one track of a double route can be claimed.",
      "When anyone drops to 2 or fewer trains, everyone gets one final turn, then tickets are revealed and scored.",
    ]),
    section("Controls", [
      "Tap deck or face-up cards to draw; Claim mode then tap a route and Confirm. Tickets are toggled in the offer panel.",
      "Keys: 1 draw, 2 claim, 3 tickets, Space primary action, Esc cancel, H help, C cheats, I hint, R restart.",
    ]),
  );
}

export const ticketToRideGame: GameDefinition = {
  meta: {
    id: "ticket-to-ride",
    name: "Ticket to Ride",
    category: "board",
    catLabel: "Board",
    pixelArt: true,
    description:
      "Claim colourful train routes across North America, complete secret destination tickets and build the longest path to win.",
    modes: ["soloBot", "local"],
    layouts: ["single"],
    maxPlayers: 4,
    hiddenInfo: true,
    hud: [
      { key: "turn", label: "TURN", initial: "You" },
      { key: "score", label: "SCORE", initial: "0" },
      { key: "trains", label: "TRAINS", initial: "45" },
      { key: "hand", label: "HAND", initial: "4" },
      { key: "tickets", label: "TICKETS", initial: "0" },
    ],
    pad: {
      dpad: false,
      actions: [
        { id: "draw", label: "Draw", variant: "primary" },
        { id: "claim", label: "Claim", variant: "ghost" },
        { id: "tickets", label: "Tickets", variant: "ghost" },
        { id: "hint", label: "Hint", variant: "ghost" },
      ],
    },
  },
  create({ shell }) {
    return new TicketRideGame(shell);
  },
};
