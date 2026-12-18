import { h } from "../../app/dom";
import type { GameDefinition, GameInstance } from "../../engine/types";
import { cheatAction, cheatSection, cheatToggle } from "../../shell/CheatMenu";
import type { GameShell } from "../../shell/GameShell";
import { cardLabel, type CandyCard } from "./logic";
import { CandyLandScene } from "./scene";

const CHEAT_CARDS: readonly (CandyCard | null)[] = [
  null,
  { type: "single", color: "red" },
  { type: "double", color: "blue" },
  { type: "picture", landmark: "Peppermint Forest" },
  { type: "picture", landmark: "Almost There" },
];

class CandyLandGame implements GameInstance {
  readonly scenes: GameInstance["scenes"];
  private readonly shell: GameShell;
  private readonly scene: CandyLandScene;
  private cheatCardIndex = 0;

  constructor(shell: GameShell) {
    this.shell = shell;
    this.scene = new CandyLandScene(shell, {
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
      eyebrow: "Kids",
      title: "Candy Land",
      tagline: "Draw a card, hop to the matching colour, and race your gingerbread token to Candy Castle. No reading, no losing - just candy!",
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
      note: "Offline only. Assisted runs do not save your fastest win.",
      sections: [
        cheatSection("cards", "Cards", [
          cheatAction(
            "next-card",
            `Next card: ${this.cheatCardIndex === 0 ? "random" : cardLabel(CHEAT_CARDS[this.cheatCardIndex] as CandyCard)}`,
            () => {
              this.cheatCardIndex = (this.cheatCardIndex + 1) % CHEAT_CARDS.length;
              scene.session.cheats.forceCard = CHEAT_CARDS[this.cheatCardIndex] ?? null;
              this.shell.refreshCheats();
            },
          ),
          cheatToggle("sticky", "Sticky shield (no skipped turns)", scene.session.cheats.stickyShield, () => {
            scene.session.cheats.stickyShield = !scene.session.cheats.stickyShield;
            scene.session.cheated = true;
          }),
        ]),
        cheatSection("finish", "Finish", [
          cheatAction("win", "Instant win", () => {
            this.shell.hideDialog("cheats");
            scene.session.instantWin();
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
      "Be the first gingerbread token to reach Candy Castle at the end of the rainbow path.",
    ]),
    section("Your turn", [
      "Tap the deck (or the Draw pad button) to flip a card. Your token moves by itself - there are no choices to make.",
      "Single colour: hop to the next space of that colour. Double colour: hop to the second next space.",
      "Picture card: jump straight to that landmark, forwards or backwards.",
    ]),
    section("Special spaces", [
      "Double-arrow spaces are shortcuts - landing on one jumps you ahead.",
      "X spaces are sticky: your next turn is skipped, with a friendly message.",
      "Everyone can share a space. Nobody bumps or blocks anyone.",
    ]),
    section("Controls", [
      "Tap the deck card, Space or Enter to draw. H help, C cheats, I hint, R restart, Esc pause.",
      "On touch, use the Draw pad button - one tap is the only move this game needs.",
    ]),
  );
}

export const candyLandGame: GameDefinition = {
  meta: {
    id: "candy-land",
    name: "Candy Land",
    category: "kids",
    catLabel: "Kids",
    pixelArt: true,
    description:
      "Draw a card and hop to the matching colour along the rainbow path to Candy Castle. Shortcuts, sticky spaces and picture jumps - no reading needed.",
    modes: ["soloBot", "local"],
    layouts: ["single"],
    maxPlayers: 4,
    hiddenInfo: false,
    hud: [
      { key: "turn", label: "TURN", initial: "You" },
      { key: "leader", label: "LEADER", initial: "-" },
      { key: "deck", label: "CARDS", initial: "52" },
      { key: "draws", label: "YOUR DRAWS", initial: "0" },
      { key: "best", label: "FASTEST WIN", initial: "-" },
    ],
    pad: {
      dpad: false,
      actions: [
        { id: "draw", label: "Draw", variant: "primary" },
        { id: "hint", label: "Hint", variant: "ghost" },
      ],
    },
  },
  create({ shell }) {
    return new CandyLandGame(shell);
  },
};
