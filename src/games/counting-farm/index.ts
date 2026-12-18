import { h } from "../../app/dom";
import type { RoomContext } from "../../core/rooms/types";
import type { RaceQuizGame } from "../../core/rooms/race-quiz";
import type { GameDefinition, GameInstance } from "../../engine/types";
import { RaceQuizScene, mountRace } from "../../shell/RaceQuizScene";
import { cheatAction, cheatSection, cheatToggle, type CheatLevelNav } from "../../shell/CheatMenu";
import type { GameShell } from "../../shell/GameShell";
import type { CountingFarmLevel } from "./logic";
import { COUNT_ADAPTER, COUNT_RACE } from "./online";
import { CountingFarmScene } from "./scene";

class CountingFarmGame implements GameInstance {
  readonly scenes: GameInstance["scenes"];
  private readonly shell: GameShell;
  private readonly scene: CountingFarmScene | null;
  private readonly race: RaceQuizGame<CountingFarmLevel, number> | null;
  private readonly raceScene: RaceQuizScene<CountingFarmLevel, number> | null;

  constructor(shell: GameShell, room?: RoomContext) {
    this.shell = shell;
    if (room) {
      this.scene = null;
      const mounted = mountRace(shell, room, COUNT_RACE, COUNT_ADAPTER);
      this.race = mounted.race;
      this.raceScene = mounted.scene;
      this.scenes = [mounted.scene];
    } else {
      this.race = null;
      this.raceScene = null;
      this.scene = new CountingFarmScene(shell, {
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
    this.shell.showCheats(() => ({
      note: "Cheats are free in this solo counting game - they never block progress.",
      sections: [
        cheatSection("toggles", "Toggles", [
          cheatToggle("reveal", "Reveal answer", scene.isRevealOn(), () => scene.toggleRevealCheat()),
        ]),
        cheatSection("actions", "Actions", [
          cheatAction("fifty", "50:50 (hide one wrong)", () => {
            this.shell.hideDialog("cheats");
            scene.fiftyCheat();
          }),
          cheatAction("star", "+1 star", () => {
            this.shell.hideDialog("cheats");
            scene.addStarCheat();
          }),
          cheatAction("skip", "Skip round", () => {
            this.shell.hideDialog("cheats");
            scene.skipCheat();
          }),
          cheatAction("hint", "Hint", () => {
            this.shell.hideDialog("cheats");
            scene.hint();
          }),
        ]),
      ],
    }));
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
    section("Desktop", [
      "Count the animals, then click the right number or press 1-3.",
      "Arrow keys move the selection; Space or Enter picks it.",
      "H help, C cheats, P pause, R restart, Esc closes dialogs.",
    ]),
    section("Mobile", [
      "Tap an answer, or use the pad: arrows move, Pick answers, Hint helps.",
      "Help, Cheats and Pause live in the top bar.",
    ]),
    section("Rules", [
      "Each round asks either for every animal or for one kind - read the question.",
      "A correct answer earns one star. Timed rounds start at level 36.",
      "There is no game over: a wrong answer or a timeout shows the answer and moves on.",
    ]),
    section("Campaign", [
      "Levels 1-100 are the handcrafted legacy rounds.",
      "Level 101+ continues with the deterministic endless generator.",
      "Progress, stars and best times are saved in gamespace.v2.counting-farm.",
    ]),
    section("Cheats", ["Reveal the answer, 50:50, add a star, skip the round, or ask for a hint."]),
  );
}

export const countingFarmGame: GameDefinition = {
  meta: {
    id: "counting-farm",
    name: "Counting Farm",
    category: "kids",
    catLabel: "Kids",
    description:
      "Count the farm animals and pick the right number. 100 handcrafted rounds, then endless 101+.",
    modes: ["solo", "room"],
    layouts: ["single"],
    maxPlayers: 4,
    hiddenInfo: false,
    pixelArt: true,
    hud: [
      { key: "level", label: "LEVEL", initial: "1/100" },
      { key: "stars", label: "STARS", initial: "0" },
      { key: "time", label: "TIME", initial: "\u2014" },
      { key: "best", label: "BEST", initial: "\u2014" },
    ],
    pad: {
      dpad: true,
      actions: [
        { id: "ok", label: "Pick", variant: "primary" },
        { id: "hint", label: "Hint", variant: "ghost" },
      ],
    },
  },
  create({ shell, room }) {
    return new CountingFarmGame(shell, room);
  },
};
