import { h } from "../../app/dom";
import type { RoomContext } from "../../core/rooms/types";
import type { RaceQuizGame } from "../../core/rooms/race-quiz";
import type { GameDefinition, GameInstance } from "../../engine/types";
import { cheatAction, cheatSection, cheatToggle, type CheatLevelNav } from "../../shell/CheatMenu";
import { RaceQuizScene, mountRace } from "../../shell/RaceQuizScene";
import type { GameShell } from "../../shell/GameShell";
import { LIVES, MAX_LIVES, TURN_MS, type PqQuestion } from "./logic";
import { CAMPAIGN_LEVELS } from "./levels";
import { PERIODIC_ADAPTER, PERIODIC_RACE } from "./online";
import { PeriodicQuizScene } from "./scene";
import type { PqCheatAction } from "./session";

class PeriodicQuizGame implements GameInstance {
  readonly scenes: GameInstance["scenes"];
  private readonly shell: GameShell;
  private readonly scene: PeriodicQuizScene | null;
  private readonly race: RaceQuizGame<PqQuestion, string> | null;
  private readonly raceScene: RaceQuizScene<PqQuestion, string> | null;

  constructor(shell: GameShell, room?: RoomContext) {
    this.shell = shell;
    if (room) {
      this.scene = null;
      const mounted = mountRace(shell, room, PERIODIC_RACE, PERIODIC_ADAPTER);
      this.race = mounted.race;
      this.raceScene = mounted.scene;
      this.scenes = [mounted.scene];
    } else {
      this.race = null;
      this.raceScene = null;
      this.scene = new PeriodicQuizScene(shell, {
        onHelp: () => this.help(),
        onCheats: () => this.cheats(),
        onLevels: () => this.levels(),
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
    const session = scene.session;
    const run = (action: PqCheatAction, close: boolean): void => {
      const done = scene.runCheat(action);
      if (close && done) this.shell.hideDialog("cheats");
    };

    this.shell.showCheats(() => ({
      note: "Practice aids from the legacy game. Any cheat marks the run as assisted and disables best-score saving.",
      sections: [
        cheatSection("cheats", "Cheats", [
          cheatToggle("reveal", "Reveal answer", session.revealAnswer, () => run("reveal", false)),
          cheatAction("fifty", session.fifty ? "50:50 (used)" : "50:50", () => run("fifty", false)),
          cheatAction("hint", session.hintVisible ? "Hint (shown)" : "Hint", () => run("hint", false)),
          cheatAction("life", `+1 life (${session.lives}/${MAX_LIVES})`, () => run("life", false)),
          cheatAction("skip", "Skip question", () => run("skip", true)),
          cheatAction("solve", "Auto-solve", () => run("solve", true)),
          cheatAction("close", "Close", () => this.shell.hideDialog("cheats")),
        ]),
      ],
    }));
  }

  levels(): void {
    if (this.race || !this.scene) return;
    const unlocked = this.scene.session.unlocked;
    const current = this.scene.session.levelIndex;
    const input = h("input", {
      type: "number",
      min: "1",
      max: String(unlocked),
      value: String(current),
      style: "width:96px;padding:8px",
    });
    const play = (index: number): void => {
      this.shell.hideDialog("levels");
      this.scene?.startLevel(index);
    };
    const playInput = (): void => {
      const value = Math.floor(Number(input.value));
      if (!Number.isFinite(value)) return;
      play(Math.max(1, Math.min(unlocked, value)));
    };

    this.shell.showDialog("levels", {
      title: "Campaign levels",
      body: h(
        "div",
        {},
        h("p", {
          class: "shell-cheat-note",
          text: `Levels 1-${unlocked} unlocked. Levels 1-${CAMPAIGN_LEVELS} are handcrafted packs; 101+ is endless.`,
        }),
        h(
          "div",
          { class: "shell-overlay-actions" },
          input,
          h("button", { class: "shell-button primary", type: "button", onclick: playInput }, "Play"),
        ),
        h(
          "div",
          { class: "shell-overlay-actions" },
          h("button", { class: "shell-button", type: "button", onclick: () => play(1) }, "Level 1"),
          h("button", { class: "shell-button", type: "button", onclick: () => play(unlocked) }, `Latest (${unlocked})`),
          unlocked > CAMPAIGN_LEVELS
            ? h("button", { class: "shell-button", type: "button", onclick: () => play(101) }, "Endless 101")
            : null,
        ),
      ),
      actions: [{ label: "Close" }],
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

function section(title: string, items: string[]): HTMLElement {
  return h("div", {}, h("h3", { text: title }), h("ul", {}, items.map((item) => h("li", { text: item }))));
}

function helpBody(): HTMLElement {
  return h(
    "div",
    {},
    section("Goal", [
      `Answer periodic-table questions before time runs out. You have ${LIVES} lives; a wrong answer or a ${TURN_MS / 1000}-second timeout costs one.`,
      "Clear every question in the level to unlock the next campaign level.",
    ]),
    section("Question types", [
      "Find on table - tap the cell matching the given name + symbol.",
      "Name - pick the element with the given atomic number.",
      "Symbol - pick the symbol belonging to the element.",
      "Atomic number - pick the number of the given element.",
    ]),
    section("Desktop controls", [
      "Mouse: click cells and options. Hovering a cell updates the focus strip.",
      "Arrows move the table cursor (find questions) or the option focus; Enter / Space confirms.",
      "1-4 pick an option. H help, C cheats, P pause, R restart, Esc closes overlays.",
    ]),
    section("Mobile controls", [
      "Tap cells or options directly, or use the pad: D-pad steers, Pick confirms, Hint shows the clue, Levels opens the campaign list.",
    ]),
    section("Campaign", [
      `Levels 1-${CAMPAIGN_LEVELS} are the handcrafted legacy question packs.`,
      "Level 101+ is the deterministic endless generator, seeded by level number.",
      "Progress, best level and best score are saved in gamespace.v2.periodic-quiz.",
    ]),
    section("Cheats", [
      "Reveal answer, 50:50, +1 life, skip and auto-solve. Any cheat marks the run as assisted and disables best-score saving.",
      "The clock stops while any dialog or the pause overlay is open.",
    ]),
  );
}

export const periodicQuizGame: GameDefinition = {
  meta: {
    id: "periodic-quiz",
    name: "Periodic Quiz",
    category: "educational",
    catLabel: "Educational",
    description:
      "Campaign periodic-table quiz: 100 handcrafted element levels, then endless generated element packs from level 101+.",
    pixelArt: true,
    modes: ["solo", "room"],
    layouts: ["single"],
    maxPlayers: 4,
    hiddenInfo: false,
    hud: [
      { key: "level", label: "LEVEL", initial: "1" },
      { key: "question", label: "QUESTION", initial: "1/10" },
      { key: "score", label: "SCORE", initial: "0" },
      { key: "lives", label: "LIVES", initial: String(LIVES) },
      { key: "best", label: "BEST", initial: "0" },
      { key: "time", label: "TIME", initial: "25s" },
      { key: "status", label: "STATUS", initial: "Ready" },
    ],
    pad: {
      dpad: true,
      actions: [
        { id: "pick", label: "Pick", variant: "primary" },
        { id: "hint", label: "Hint", variant: "ghost" },
        { id: "levels", label: "Levels", variant: "ghost" },
      ],
    },
  },
  create({ shell, room }) {
    return new PeriodicQuizGame(shell, room);
  },
};
