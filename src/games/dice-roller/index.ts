import { h } from "../../app/dom";
import type { RoomContext } from "../../core/rooms/types";
import type { RaceQuizGame } from "../../core/rooms/race-quiz";
import type { GameDefinition, GameInstance } from "../../engine/types";
import { RaceQuizScene, mountRace } from "../../shell/RaceQuizScene";
import { cheatAction, cheatSection, type CheatLevelNav } from "../../shell/CheatMenu";
import type { GameShell } from "../../shell/GameShell";
import { DICE_ADAPTER, DICE_RACE, type DiceQuestion, type Parity } from "./online";
import { DiceRollerScene } from "./scene";

class DiceRollerGame implements GameInstance {
  readonly scenes: GameInstance["scenes"];
  private readonly shell: GameShell;
  private readonly scene: DiceRollerScene | null;
  private readonly race: RaceQuizGame<DiceQuestion, Parity> | null;
  private readonly raceScene: RaceQuizScene<DiceQuestion, Parity> | null;

  constructor(shell: GameShell, room?: RoomContext) {
    this.shell = shell;
    if (room) {
      this.scene = null;
      const mounted = mountRace(shell, room, DICE_RACE, DICE_ADAPTER);
      this.race = mounted.race;
      this.raceScene = mounted.scene;
      this.scenes = [mounted.scene];
    } else {
      this.race = null;
      this.raceScene = null;
      this.scene = new DiceRollerScene(shell, {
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
      note: "Solo practice tools. Assisted rounds do not advance the campaign or record a best score.",
      sections: [
        cheatSection("actions", "Actions", [
          cheatAction("points", "+25 points", () => {
            this.shell.hideDialog("cheats");
            scene.cheat("points");
          }),
          cheatAction("rolls", "+3 rolls", () => {
            this.shell.hideDialog("cheats");
            scene.cheat("rolls");
          }),
          cheatAction("lucky", "Lucky roll", () => {
            this.shell.hideDialog("cheats");
            scene.cheat("lucky");
          }),
          cheatAction("skip", "Skip bot", () => {
            this.shell.hideDialog("cheats");
            scene.cheat("skip");
          }),
          cheatAction("hint", "Hint: best dice count", () => {
            this.shell.hideDialog("cheats");
            scene.showHint();
          }),
        ]),
      ],
    });
  }

  cheatLevels(): CheatLevelNav {
    if (this.race || !this.scene) {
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
    section("Rules", [
      "Roll 1-6 dice on your turn; each die adds its pips to your score.",
      "Bonuses: N of a kind = 50 x N, straight 1-N = 40, three pairs = 30.",
      "Reach the target before the bot, or finish ahead when both roll limits run out.",
      "A seeded coin flip decides who starts, then turns alternate.",
      "Levels 1-100 are the handcrafted legacy table scenarios; 101+ is endless.",
    ]),
    section("Desktop", [
      "1-6 choose how many dice to roll.",
      "Space or Enter rolls \u00b7 R restarts \u00b7 N opens the next level after a win.",
      "H help \u00b7 C cheats \u00b7 I hint \u00b7 P or Esc pauses.",
    ]),
    section("Mobile", [
      "Tap a dice count, then tap Roll.",
      "The pad: left/right changes the count, Roll rolls, Hint marks the best count.",
      "Help, Cheats, Pause and Restart live in the top bar.",
    ]),
    section("Campaign", [
      "Clear a level to unlock the next one; progress and best scores are saved automatically.",
      "Cheats only work in the solo campaign; assisted rounds do not advance it.",
      "Progress is stored in gamespace.v2.dice-roller.",
    ]),
  );
}

export const diceRollerGame: GameDefinition = {
  meta: {
    id: "dice-roller",
    name: "Dice Roller",
    category: "casino",
    catLabel: "Casino",
    description:
      "Dice duel campaign: 100 handcrafted table scenarios, then endless generated scenarios from level 101+.",
    modes: ["soloBot", "room"],
    layouts: ["single"],
    maxPlayers: 4,
    hiddenInfo: false,
    pixelArt: true,
    hud: [
      { key: "level", label: "LEVEL", initial: "1/100" },
      { key: "you", label: "YOU", initial: "0/60" },
      { key: "bot", label: "BOT", initial: "0/60" },
      { key: "left", label: "LEFT", initial: "14" },
      { key: "best", label: "BEST", initial: "\u2014" },
      { key: "status", label: "STATUS", initial: "Ready" },
    ],
    pad: {
      dpad: true,
      actions: [
        { id: "roll", label: "Roll", variant: "primary" },
        { id: "hint", label: "Hint", variant: "ghost" },
      ],
    },
  },
  create({ shell, room }) {
    return new DiceRollerGame(shell, room);
  },
};
