import { h } from "../../app/dom";
import type { RoomContext } from "../../core/rooms/types";
import type { RaceQuizGame } from "../../core/rooms/race-quiz";
import type { GameDefinition, GameInstance } from "../../engine/types";
import { cheatAction, cheatSection, cheatToggle, type CheatLevelNav } from "../../shell/CheatMenu";
import { RaceQuizScene, mountRace } from "../../shell/RaceQuizScene";
import type { GameShell } from "../../shell/GameShell";
import { CAMPAIGN_LEVELS, type PatternPartyLevel } from "./levels";
import { PATTERN_ADAPTER, PATTERN_RACE } from "./online";
import { PatternPartyScene } from "./scene";

class PatternPartyGame implements GameInstance {
  readonly scenes: GameInstance["scenes"];
  private readonly shell: GameShell;
  private readonly scene: PatternPartyScene | null;
  private readonly race: RaceQuizGame<PatternPartyLevel, number> | null;
  private readonly raceScene: RaceQuizScene<PatternPartyLevel, number> | null;

  constructor(shell: GameShell, room?: RoomContext) {
    this.shell = shell;
    if (room) {
      this.scene = null;
      const mounted = mountRace(shell, room, PATTERN_RACE, PATTERN_ADAPTER);
      this.race = mounted.race;
      this.raceScene = mounted.scene;
      this.scenes = [mounted.scene];
    } else {
      this.race = null;
      this.raceScene = null;
      this.scene = new PatternPartyScene(shell, {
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

    this.shell.showCheats(() => ({
      note: "Cheats only change your own screen. +1 point adds to your session score.",
      sections: [
        cheatSection("toggles", "Toggles", [
          cheatToggle("hint", "Answer hint", scene.isCheatOn("hint"), () =>
            scene.toggleCheat("hint"),
          ),
          cheatToggle("fifty", "50 / 50", scene.isCheatOn("fifty"), () =>
            scene.toggleCheat("fifty"),
          ),
          cheatToggle("auto", "Auto answer", scene.isCheatOn("auto"), () =>
            scene.toggleCheat("auto"),
          ),
        ]),
        cheatSection("actions", "Actions", [
          cheatAction("point", "+1 point", () => {
            scene.addPointCheat();
            this.shell.hideDialog("cheats");
          }),
        ]),
      ],
    }));
  }

  destroy(): void {
    this.race?.destroy();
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
}

function helpBody(): HTMLElement {
  const section = (title: string, items: string[]): HTMLElement =>
    h("div", {}, h("h3", { text: title }), h("ul", {}, items.map((item) => h("li", { text: item }))));

  return h(
    "div",
    {},
    section("Rules", [
      "Four tiles follow a secret rule - shapes, colors, or both. The dark blinking box is the missing fifth tile.",
      "Find the rule, then pick the tile that comes next from the three choices.",
      "Example: circle, square, circle, square... the next tile is a circle.",
      "One pick per try: a wrong answer or a timeout shows the answer and retries the same level.",
      "Some levels have a timer. Levels 1-100 are handcrafted; 101+ is endless.",
    ]),
    section("Desktop", [
      "1 / 2 / 3 pick a tile; Left / Right move the selection; Enter or Space confirm.",
      "H help, C cheats, R restart the level, P or Esc pause.",
    ]),
    section("Mobile", [
      "Tap a tile, or use the PICK pad (left / pick / right).",
      "Help, cheats, pause and restart live in the top bar.",
    ]),
    section("Campaign", [
      `100 handcrafted levels, then endless generated levels from ${CAMPAIGN_LEVELS + 1}.`,
      "Progress, unlocked level and best score are saved in gamespace.v2.pattern-party.",
    ]),
  );
}

export const patternPartyGame: GameDefinition = {
  meta: {
    id: "pattern-party",
    name: "Pattern Party",
    category: "kids",
    catLabel: "Kids",
    description:
      "Spot the rule and tap the tile that comes next in this singleplayer pattern puzzle. 100 handcrafted levels, then endless 101+.",
    modes: ["solo", "room"],
    layouts: ["single"],
    maxPlayers: 4,
    hiddenInfo: false,
    pixelArt: true,
    hud: [
      { key: "level", label: "LEVEL", initial: "1 / 100" },
      { key: "time", label: "TIME", initial: "--" },
      { key: "rule", label: "RULE", initial: "Alternating shapes" },
      { key: "score", label: "SCORE", initial: "0" },
      { key: "best", label: "BEST", initial: "0" },
    ],
    pad: {
      dpad: false,
      actions: [
        { id: "left", label: "\u25c0", variant: "ghost" },
        { id: "ok", label: "Pick", variant: "primary" },
        { id: "right", label: "\u25b6", variant: "ghost" },
      ],
    },
  },
  create({ shell, room }) {
    return new PatternPartyGame(shell, room);
  },
};
