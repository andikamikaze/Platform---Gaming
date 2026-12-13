import { h } from "../../app/dom";
import type { RoomContext } from "../../core/rooms/types";
import type { RaceQuizGame } from "../../core/rooms/race-quiz";
import type { GameDefinition, GameInstance } from "../../engine/types";
import { RaceQuizScene, mountRace } from "../../shell/RaceQuizScene";
import type { GameShell } from "../../shell/GameShell";
import type { OddOneOutLevel } from "./levels";
import { ODD_ADAPTER, ODD_RACE } from "./online";
import { OddOneOutScene } from "./scene";

class OddOneOutGame implements GameInstance {
  readonly scenes: GameInstance["scenes"];
  private readonly shell: GameShell;
  private readonly scene: OddOneOutScene | null;
  private readonly race: RaceQuizGame<OddOneOutLevel, number> | null;
  private readonly raceScene: RaceQuizScene<OddOneOutLevel, number> | null;

  constructor(shell: GameShell, room?: RoomContext) {
    this.shell = shell;
    if (room) {
      this.scene = null;
      const mounted = mountRace(shell, room, ODD_RACE, ODD_ADAPTER);
      this.race = mounted.race;
      this.raceScene = mounted.scene;
      this.scenes = [mounted.scene];
    } else {
      this.race = null;
      this.raceScene = null;
      this.scene = new OddOneOutScene(shell, {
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
    const toggle = (label: string, on: boolean, onClick: () => void): HTMLElement =>
      h(
        "button",
        { class: "shell-button", type: "button", onclick: onClick },
        `${label}: ${on ? "ON" : "OFF"}`,
      );

    this.shell.showDialog("cheats", {
      title: "Cheats",
      body: h(
        "div",
        {},
        h("p", {
          text: "Using cheats marks the round as assisted. The timer pauses while this menu is open.",
        }),
        toggle("X-ray vision", scene.isXray(), () => {
          scene.toggleXray();
          this.cheats();
        }),
        toggle("Freeze timer", scene.isFrozen(), () => {
          scene.freezeCheat();
          this.cheats();
        }),
        h(
          "button",
          {
            class: "shell-button",
            type: "button",
            onclick: () => {
              scene.addTimeCheat();
              this.cheats();
            },
          },
          "+10 seconds",
        ),
        h(
          "button",
          {
            class: "shell-button",
            type: "button",
            onclick: () => {
              this.shell.hideDialog("cheats");
              scene.autoAnswer();
            },
          },
          "Auto-answer",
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
    section("Goal", [
      "Each level shows 4 or 6 pictures and exactly one is different. Pick it before the timer empties.",
      "A correct pick scores a point and moves on; a miss or timeout retries the same level.",
      "The prompt above the board always says what to look for.",
    ]),
    section("What can differ", [
      "Color, size, mirror, shape, tilt, or a missing detail.",
      "Levels 1-100 ramp up from one row of easy color rounds to tighter timers and 6-picture rounds.",
      "Level 101+ is endless: rounds are generated from the level number, and the timer tightens every 25 levels.",
    ]),
    section("Desktop", [
      "Click a picture, or press 1-6.",
      "Arrow keys or WASD move the selection ring; Enter or Space picks it.",
      "H help, C cheats, R restart the level, P pause, Esc closes dialogs.",
    ]),
    section("Mobile", [
      "Tap a picture, or use the on-screen D-pad, Pick and Hint buttons.",
    ]),
    section("Cheats & progress", [
      "X-ray vision, timer freeze, +10 seconds and auto-answer live in the Cheats dialog.",
      "Best level and endless progress are saved automatically in this browser.",
    ]),
  );
}

export const oddOneOutGame: GameDefinition = {
  meta: {
    id: "odd-one-out",
    name: "Odd One Out",
    category: "kids",
    catLabel: "Kids",
    description:
      "Spot the one picture that is different before the timer runs out. 100 handcrafted levels, then endless 101+.",
    modes: ["solo", "room"],
    layouts: ["single"],
    maxPlayers: 4,
    hiddenInfo: false,
    hud: [
      { key: "level", label: "LEVEL", initial: "1/100" },
      { key: "score", label: "SCORE", initial: "0" },
      { key: "best", label: "BEST", initial: "0" },
      { key: "time", label: "TIME", initial: "20s" },
    ],
    pad: {
      dpad: true,
      actions: [
        { id: "pick", label: "Pick", variant: "primary" },
        { id: "hint", label: "Hint" },
      ],
    },
  },
  create({ shell, room }) {
    return new OddOneOutGame(shell, room);
  },
};
