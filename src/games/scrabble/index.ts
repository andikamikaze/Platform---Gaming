import { h } from "../../app/dom";
import type { GameDefinition, GameInstance } from "../../engine/types";
import { cheatAction, cheatSection } from "../../shell/CheatMenu";
import type { GameShell } from "../../shell/GameShell";
import { ScrabbleScene } from "./scene";

class ScrabbleGame implements GameInstance {
  readonly scenes: GameInstance["scenes"];
  private readonly shell: GameShell;
  private readonly scene: ScrabbleScene;

  constructor(shell: GameShell) {
    this.shell = shell;
    this.scene = new ScrabbleScene(shell, {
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
    return {
      eyebrow: "Word",
      title: "Scrabble",
      tagline: "Build interlocking words on the 15x15 board. Practice solo for your best score, or duel the bot in a full match.",
      badges: ["Solo", "VS Bot"],
      actions: [
        {
          id: "solo",
          label: "Solo Practice",
          hint: "Chase your best score, hints on",
          primary: true,
          onSelect: () => this.scene.setupGame("solo"),
        },
        {
          id: "vsbot",
          label: "VS Bot",
          hint: "Full match vs the bot",
          onSelect: () => this.scene.setupGame("vsBot"),
        },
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
        cheatSection("tiles", "Tiles", [
          cheatAction("blank", "Add a blank tile to your rack", () => {
            scene.session.addBlankTile();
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
      "Score more points than the bot (or your best solo score) by forming valid words on the 15x15 board.",
      "The first word must cover the centre star. Every later word must touch tiles already played.",
    ]),
    section("Your turn", [
      "Tap a rack tile, then tap a board square to place it. Tap a placed tile to take it back. Press PLAY to score the move.",
      "Premium squares count only on the turn a tile first lands on them: DL/TL multiply letters, DW/TW multiply whole words.",
      "Using all 7 rack tiles scores a 50-point bingo. Refill to 7 after each play.",
    ]),
    section("Other actions", [
      "Shuffle reorders your rack. Exchange swaps selected tiles with the bag (needs 7+ tiles in the bag). Pass skips your turn.",
      "Six scoreless turns in a row ends the game. Tiles left on a rack are subtracted; whoever goes out collects them.",
      "Blank tiles score 0 - tap one, tap a square, then pick its letter.",
    ]),
    section("Modes", [
      "Solo Practice: one board, chase your best score with hints. VS Bot: a full match against an Easy bot.",
      "Words are validated against the built-in house dictionary (enable1-based word list).",
    ]),
    section("Controls", [
      "Tap tiles and squares to play. Space plays your draft, Esc clears, H help, C cheats, I hint, R restart.",
    ]),
  );
}

export const scrabbleGame: GameDefinition = {
  meta: {
    id: "scrabble",
    name: "Scrabble",
    category: "words",
    catLabel: "Word",
    pixelArt: true,
    description:
      "Build interlocking words on the 15x15 premium board. Solo practice for your best score, or a full match against the bot.",
    modes: ["solo", "soloBot"],
    layouts: ["single"],
    maxPlayers: 2,
    hiddenInfo: true,
    hud: [
      { key: "turn", label: "TURN", initial: "You" },
      { key: "you", label: "YOU", initial: "0" },
      { key: "bot", label: "BOT / BAG", initial: "93" },
      { key: "bag", label: "BAG", initial: "93" },
      { key: "best", label: "BEST", initial: "-" },
    ],
    pad: {
      dpad: false,
      actions: [
        { id: "play", label: "Play", variant: "primary" },
        { id: "hint", label: "Hint", variant: "ghost" },
        { id: "shuffle", label: "Shuffle", variant: "ghost" },
        { id: "exchange", label: "Exchange", variant: "ghost" },
        { id: "pass", label: "Pass", variant: "ghost" },
      ],
    },
  },
  create({ shell }) {
    return new ScrabbleGame(shell);
  },
};
