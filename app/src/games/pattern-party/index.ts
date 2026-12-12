import { h } from "../../app/dom";
import type { RoomContext } from "../../core/rooms/types";
import type { RaceQuizGame } from "../../core/rooms/race-quiz";
import type { GameDefinition, GameInstance } from "../../engine/types";
import { RaceQuizScene, mountRace } from "../../shell/RaceQuizScene";
import type { GameShell } from "../../shell/GameShell";
import { CAMPAIGN_LEVELS, type PatternPartyLevel } from "./levels";
import { PATTERN_ADAPTER, PATTERN_RACE } from "./online";
import { PatternPartyScene } from "./scene";
import type { CheatName } from "./session";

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
      this.shell.showDialog("cheats", {
        title: "Cheats",
        body: h("p", { class: "shell-cheat-note", text: "Cheats are disabled in online rooms." }),
        actions: [{ label: "Close" }],
      });
      return;
    }
    const scene = this.scene;
    if (!scene) return;
    const toggle = (name: CheatName, label: string): HTMLElement =>
      h(
        "button",
        {
          class: "shell-button",
          type: "button",
          onclick: () => {
            scene.toggleCheat(name);
            this.cheats();
          },
        },
        `${label}: ${scene.isCheatOn(name) ? "ON" : "OFF"}`,
      );

    this.shell.showDialog("cheats", {
      title: "Cheat lab",
      body: h(
        "div",
        {},
        h("p", {
          class: "shell-cheat-note",
          text: "Cheats only change your own screen. +1 point adds to your session score.",
        }),
        h(
          "div",
          { class: "shell-cheats" },
          toggle("hint", "Answer hint"),
          toggle("fifty", "50 / 50"),
          toggle("auto", "Auto answer"),
          h(
            "button",
            {
              class: "shell-button",
              type: "button",
              onclick: () => {
                scene.addPointCheat();
                this.shell.hideDialog("cheats");
              },
            },
            "+1 point",
          ),
        ),
      ),
    });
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
      "Four tiles follow a secret rule - shapes, colors, or both. The dashed box is the missing fifth tile.",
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
