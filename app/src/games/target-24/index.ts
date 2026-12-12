import { h } from "../../app/dom";
import type { RoomContext } from "../../core/rooms/types";
import type { RaceQuizGame } from "../../core/rooms/race-quiz";
import type { GameDefinition, GameInstance } from "../../engine/types";
import { RaceQuizScene, mountRace } from "../../shell/RaceQuizScene";
import type { GameShell } from "../../shell/GameShell";
import { TARGET24_ADAPTER, TARGET24_RACE, type T24RaceQuestion } from "./online";
import { Target24Scene } from "./scene";

class Target24Game implements GameInstance {
  readonly scenes: GameInstance["scenes"];
  private readonly shell: GameShell;
  private readonly scene: Target24Scene | null;
  private readonly race: RaceQuizGame<T24RaceQuestion, string> | null;
  private readonly raceScene: RaceQuizScene<T24RaceQuestion, string> | null;

  constructor(shell: GameShell, room?: RoomContext) {
    this.shell = shell;
    if (room) {
      this.scene = null;
      const mounted = mountRace(shell, room, TARGET24_RACE, TARGET24_ADAPTER);
      this.race = mounted.race;
      this.raceScene = mounted.scene;
      this.scenes = [mounted.scene];
    } else {
      this.race = null;
      this.raceScene = null;
      this.scene = new Target24Scene(shell, {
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
    else this.scene?.restartRun();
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
      this.shell.showDialog("cheats", {
        title: "Cheats",
        body: h("p", { class: "shell-cheat-note", text: "Cheats are disabled in online rooms." }),
        actions: [{ label: "Close" }],
      });
      return;
    }
    const scene = this.scene;
    if (!scene) return;
    const cheat = (label: string, action: () => void): HTMLElement =>
      h(
        "button",
        {
          class: "shell-button",
          type: "button",
          onclick: () => {
            this.shell.hideDialog("cheats");
            action();
          },
        },
        label,
      );

    this.shell.showDialog("cheats", {
      title: "Cheats",
      body: h(
        "div",
        {},
        h("p", {
          class: "shell-cheat-note",
          text: "Casual helpers: solved levels still count, but they are shortcuts past the puzzle.",
        }),
        h(
          "div",
          { class: "shell-overlay-actions" },
          cheat("Hint", () => scene.doHint()),
          cheat("Solve puzzle", () => scene.solveCheat()),
          cheat("Reset timer", () => scene.resetTimerCheat()),
          cheat("+1 level", () => scene.levelUpCheat()),
          cheat("Reveal solution", () => scene.revealCheat()),
          cheat("Go to level 100", () => scene.gotoLevelCheat(100)),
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
      "Combine all four numbers into one value of exactly 24 using +, -, x and /.",
      "Fractions are allowed; division by zero is blocked.",
      "Every puzzle is verified solvable, and Undo is always free.",
    ]),
    section("How to merge", [
      "Tap a number, tap an operator, then tap a second number - the two tiles merge into the result.",
      "You can also start with the operator. The merged tile shows its expression.",
      "Keep merging until one tile remains: exactly 24 clears the level.",
    ]),
    section("Desktop", [
      "Keys 1-4 pick tiles; + - x / pick operators; U undoes.",
      "H help, C cheats, P or Esc pause, R restart, Enter retries or continues.",
    ]),
    section("Mobile", [
      "Tap tiles and operators directly on the board.",
      "The pad holds Undo, Hint, Skip and Reset.",
      "Pause freezes the countdown; it resumes from the same second.",
    ]),
    section("Campaign", [
      "Levels 1-100 are the handcrafted legacy campaign, 100 seconds each.",
      "Level 101+ is a deterministic endless generator.",
      "Progress and best solved count are saved on this device.",
    ]),
  );
}

export const target24Game: GameDefinition = {
  meta: {
    id: "target-24",
    name: "Target 24",
    category: "trivia",
    catLabel: "Trivia",
    description:
      "Four numbers, four operations - build an expression worth 24 across 100 campaign levels, then endless 101+.",
    modes: ["solo", "room"],
    layouts: ["single"],
    maxPlayers: 4,
    hiddenInfo: false,
    hud: [
      { key: "level", label: "LEVEL", initial: "1/100" },
      { key: "solved", label: "SOLVED", initial: "0" },
      { key: "time", label: "TIME", initial: "100s" },
      { key: "best", label: "BEST", initial: "0" },
      { key: "status", label: "STATUS", initial: "Ready" },
    ],
    pad: {
      dpad: false,
      actions: [
        { id: "undo", label: "Undo", variant: "ghost" },
        { id: "hint", label: "Hint", variant: "primary" },
        { id: "skip", label: "Skip", variant: "ghost" },
        { id: "reset", label: "Reset", variant: "ghost" },
      ],
    },
  },
  create({ shell, room }) {
    return new Target24Game(shell, room);
  },
};
