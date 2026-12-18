import { h } from "../../app/dom";
import type { RoomContext } from "../../core/rooms/types";
import type { RaceQuizGame } from "../../core/rooms/race-quiz";
import type { GameDefinition, GameInstance } from "../../engine/types";
import { RaceQuizScene, mountRace } from "../../shell/RaceQuizScene";
import { cheatAction, cheatSection, type CheatLevelNav } from "../../shell/CheatMenu";
import type { GameShell } from "../../shell/GameShell";
import type { EmojiGuessCard } from "./logic";
import { EMOJI_ADAPTER, EMOJI_RACE } from "./online";
import { EmojiGuessScene } from "./scene";

class EmojiGuessGame implements GameInstance {
  readonly scenes: GameInstance["scenes"];
  private readonly shell: GameShell;
  private readonly scene: EmojiGuessScene | null;
  private readonly race: RaceQuizGame<EmojiGuessCard, string> | null;
  private readonly raceScene: RaceQuizScene<EmojiGuessCard, string> | null;

  constructor(shell: GameShell, room?: RoomContext) {
    this.shell = shell;
    if (room) {
      this.scene = null;
      const mounted = mountRace(shell, room, EMOJI_RACE, EMOJI_ADAPTER);
      this.race = mounted.race;
      this.raceScene = mounted.scene;
      this.scenes = [mounted.scene];
    } else {
      this.race = null;
      this.raceScene = null;
      this.scene = new EmojiGuessScene(shell);
      this.scenes = [this.scene];
    }
  }

  startRoom(): void {
    this.race?.start();
  }

  pause(paused: boolean): void {
    if (this.raceScene) this.raceScene.setPaused(paused);
    else this.scene?.setPaused(paused);
  }

  restart(): void {
    if (this.race) this.race.rematch();
    else this.scene?.restartLevel();
  }

  newGame(): void {
    if (this.race) return;
    this.scene?.newGame();
  }

  help(): void {
    this.shell.showDialog("help", {
      title: "How to play",
      wide: true,
      body: helpBody(),
      actions: [{ label: "Got it", variant: "primary" }],
    });
  }

  cheats(): void {
    if (this.race) {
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
    if (!scene) return;

    this.shell.showCheats({
      note: "Cheat runs are marked assisted and are not saved as progress.",
      sections: [
        cheatSection("actions", "Actions", [
          cheatAction("reveal", "Reveal answer", () => {
            this.shell.hideDialog("cheats");
            scene.revealCheat();
          }),
          cheatAction(
            "solve",
            "Solve this card",
            () => {
              this.shell.hideDialog("cheats");
              scene.solveCheat();
            },
            { variant: "primary" },
          ),
          cheatAction("letter", "Free letter", () => {
            this.shell.hideDialog("cheats");
            scene.freeLetterCheat();
          }),
          cheatAction("tries", "Refill tries", () => {
            this.shell.hideDialog("cheats");
            scene.refillTriesCheat();
          }),
        ]),
      ],
    });
  }

  cheatLevels(): CheatLevelNav {
    if (!this.scene) {
      return {
        level: 1,
        disabled: true,
        hint: "Cheats are disabled in online rooms.",
        select: () => {},
        next: () => {},
        prev: () => {},
      };
    }
    return this.scene.cheatLevels();
  }

  destroy(): void {
    this.race?.destroy();
  }
}

function helpBody(): HTMLElement {
  const section = (title: string, items: string[]): HTMLElement =>
    h("div", {}, h("h3", { text: title }), h("ul", {}, items.map((item) => h("li", { text: item }))));

  return h(
    "div",
    {},
    section("Desktop", [
      "Type the word with your keyboard, then press Enter (or click Go).",
      "? reveals a letter \u00b7 Backspace/Delete deletes one character.",
      "P types the letter p while you are answering.",
      "Help, Cheats and Pause live in the top bar (Restart is in the Pause menu); Esc closes dialogs or pauses.",
    ]),
    section("Mobile", [
      "Tap the on-screen keys, then Go.",
      "The pad adds Hint, Keys, Del and Guess; Keys toggles the on-screen keyboard.",
    ]),
    section("Rules", [
      "Each card shows two pictograms - combine them into one compound word.",
      "5 guesses and 2 hints per card. A hint reveals one hidden letter.",
      "Run out of guesses and the answer is revealed: retry the card.",
      "Clear a card to unlock the next one. Progress is saved in this browser.",
    ]),
    section("Campaign", [
      "Levels 1-100 are the handcrafted legacy cards.",
      "Level 101+ is a deterministic endless generator from the same card bank.",
      "Progress and the best cleared count are saved in gamespace.v2.emoji-guess.",
    ]),
    section("Online", [
      "Di room, semua pemain mendapat kartu yang sama dan memilih satu jawaban per ronde.",
      "Host menilai jawaban; skor tampil setelah reveal.",
    ]),
  );
}

export const emojiGuessGame: GameDefinition = {
  meta: {
    id: "emoji-guess",
    name: "Emoji Guess",
    category: "trivia",
    catLabel: "Trivia",
    description:
      "Two pictograms, one word - solve as many as you can. 100 handcrafted levels, then endless 101+.",
    modes: ["solo", "room"],
    layouts: ["single"],
    pixelArt: true,
    maxPlayers: 4,
    hiddenInfo: false,
    hud: [
      { key: "level", label: "LEVEL", initial: "1" },
      { key: "cleared", label: "CLEARED", initial: "0" },
      { key: "tries", label: "TRIES", initial: "5" },
      { key: "hints", label: "HINTS", initial: "2" },
      { key: "best", label: "BEST", initial: "0" },
    ],
    pad: {
      dpad: false,
      actions: [
        { id: "hint", label: "Hint" },
        { id: "keys", label: "Keys", variant: "ghost" },
        { id: "back", label: "Del", variant: "ghost" },
        { id: "enter", label: "Guess", variant: "primary" },
      ],
    },
  },
  create({ shell, room }) {
    return new EmojiGuessGame(shell, room);
  },
};
