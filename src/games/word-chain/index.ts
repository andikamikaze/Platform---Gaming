import { h } from "../../app/dom";
import type { RoomContext } from "../../core/rooms/types";
import type { RaceQuizGame } from "../../core/rooms/race-quiz";
import type { GameDefinition, GameInstance } from "../../engine/types";
import { RaceQuizScene, mountRace } from "../../shell/RaceQuizScene";
import { cheatAction, cheatSection, type CheatLevelNav } from "../../shell/CheatMenu";
import type { GameShell } from "../../shell/GameShell";
import type { WordChainLevel } from "./levels";
import { CHAIN_ADAPTER, CHAIN_RACE } from "./online";
import { WordChainScene } from "./scene";

class WordChainGame implements GameInstance {
  readonly scenes: GameInstance["scenes"];
  private readonly shell: GameShell;
  private readonly scene: WordChainScene | null;
  private readonly race: RaceQuizGame<WordChainLevel, string> | null;
  private readonly raceScene: RaceQuizScene<WordChainLevel, string> | null;

  constructor(shell: GameShell, room?: RoomContext) {
    this.shell = shell;
    if (room) {
      this.scene = null;
      const mounted = mountRace(shell, room, CHAIN_RACE, CHAIN_ADAPTER);
      this.race = mounted.race;
      this.raceScene = mounted.scene;
      this.scenes = [mounted.scene];
    } else {
      this.race = null;
      this.raceScene = null;
      this.scene = new WordChainScene(shell, {
        onHelp: () => this.help(),
        onCheats: () => this.cheats(),
      });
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
      note: "Cheats are for practice: they flag the round and stop best-score saving.",
      sections: [
        cheatSection("actions", "Actions", [
          cheatAction("reveal", "Reveal a word", () => {
            this.shell.hideDialog("cheats");
            scene.revealCheat();
          }),
          cheatAction("auto", "Auto-play", () => {
            this.shell.hideDialog("cheats");
            scene.autoplayCheat();
          }),
          cheatAction("time", "+15 seconds", () => {
            this.shell.hideDialog("cheats");
            scene.timeCheat();
          }),
          cheatAction("freeze", "Freeze timer", () => {
            this.shell.hideDialog("cheats");
            scene.freezeCheat();
          }),
          cheatAction(
            "skips",
            "+2 skips",
            () => {
              this.shell.hideDialog("cheats");
              scene.skipsCheat();
            },
            { variant: "primary" },
          ),
        ]),
      ],
    });
  }

  cheatLevels(): CheatLevelNav {
    if (!this.scene) {
      return {
        level: 1,
        disabled: true,
        hint: "Level jumps are unavailable in room races.",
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
    section("Goal", [
      "Build a word chain: every word must start with the last letter of the word before it.",
      "The framed last card is stamped with that letter; played cards carry a tick and the dotted navy card is the dealt start.",
      "Reach the chain target to clear the level. The first word is dealt for you.",
      "Words must be at least 3 letters, come from the built-in 359-word list and never repeat in a chain.",
      "Run out of time, or reach a letter with no unused word, and the round ends.",
    ]),
    section("Scoring", [
      "10 points per letter for a word you type.",
      "A skip auto-plays a valid word for +5 and uses one skip.",
      "Two misses on the same turn start revealing letters of a safe word.",
      "Best score is saved when you clear a level without cheats.",
    ]),
    section("Desktop", [
      "Just type: letters fill the word, Enter adds it, Backspace or Delete deletes.",
      "Click the last tile to seed the next word with its final letter.",
      "? opens help. While typing, P is a letter; Esc pauses. The header buttons open Help, Cheats, Pause and Restart.",
    ]),
    section("Mobile", [
      "Tap the on-screen keys, then Add. Keys toggles the keyboard.",
      "The pad holds Hint, Keys, Skip and Add. Hint is a cheat hint: it shows one letter and flags the round.",
      "Pause freezes the countdown; it resumes where it stopped.",
    ]),
    section("Campaign", [
      "Levels 1-100 are the handcrafted legacy campaign.",
      "Level 101+ is a deterministic endless generator that keeps tightening the clock.",
      "Progress, unlocked level and best score are saved on this device.",
    ]),
  );
}

export const wordChainGame: GameDefinition = {
  meta: {
    id: "word-chain",
    name: "Word Chain",
    category: "words",
    catLabel: "Word",
    description:
      "Link words head-to-tail and complete the chain before time or links run out. 100 handcrafted levels, then endless 101+.",
    modes: ["solo", "room"],
    layouts: ["single"],
    maxPlayers: 4,
    hiddenInfo: false,
    pixelArt: true,
    hud: [
      { key: "level", label: "LEVEL", initial: "1/100" },
      { key: "chain", label: "CHAIN", initial: "1/8" },
      { key: "score", label: "SCORE", initial: "0" },
      { key: "skips", label: "SKIPS", initial: "2" },
      { key: "best", label: "BEST", initial: "0" },
      { key: "time", label: "TIME", initial: "20s" },
    ],
    pad: {
      dpad: false,
      actions: [
        { id: "hint", label: "Hint", variant: "ghost" },
        { id: "keys", label: "Keys", variant: "ghost" },
        { id: "skip", label: "Skip", variant: "ghost" },
        { id: "add", label: "Add", variant: "primary" },
      ],
    },
  },
  create({ shell, room }) {
    if (room) return new WordChainGame(shell, room);
    return new WordChainGame(shell);
  },
};
