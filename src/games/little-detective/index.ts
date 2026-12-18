import { h } from "../../app/dom";
import type { GameDefinition, GameInstance } from "../../engine/types";
import { cheatAction, cheatSection, cheatToggle, type CheatLevelNav } from "../../shell/CheatMenu";
import type { GameShell } from "../../shell/GameShell";
import type { CheatKey } from "./session";
import { LittleDetectiveScene } from "./scene";

const CHEATS: { key: CheatKey; label: string }[] = [
  { key: "reveal", label: "Reveal the culprit" },
  { key: "keys", label: "Mark key scene spots" },
  { key: "freeze", label: "Freeze the case clock" },
  { key: "unlock", label: "Unlock all stages" },
  { key: "whereHints", label: "Show WHERE clue answers" },
];

class LittleDetectiveGame implements GameInstance {
  readonly scenes: GameInstance["scenes"];
  private readonly shell: GameShell;
  private readonly scene: LittleDetectiveScene;

  constructor(shell: GameShell) {
    this.shell = shell;
    this.scene = new LittleDetectiveScene(shell, {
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

  help(): void {
    this.shell.showDialog("help", {
      title: "How to play",
      wide: true,
      body: helpBody(),
      actions: [{ label: "Got it", variant: "primary" }],
    });
  }

  cheats(): void {
    const scene = this.scene;
    this.shell.showCheats(() => {
      const flags = scene.cheatFlags;
      const playing = scene.phase === "play";
      const inWhere = playing && scene.activeStageId === "where";
      return {
        note: "Cheats work offline only. Using one marks the run assisted and disables best-score saving.",
        sections: [
          cheatSection(
            "toggles",
            "Toggles",
            CHEATS.map((entry) =>
              cheatToggle(entry.key, entry.label, flags[entry.key], () =>
                scene.toggleCheat(entry.key),
              ),
            ),
          ),
          cheatSection("actions", "Actions", [
            cheatAction("collect", "Collect all objects", () => scene.cheatCollect(), {
              disabled: !playing,
            }),
            cheatAction("autofill", "Fill WHERE answers", () => scene.cheatAutofill(), {
              disabled: !inWhere,
            }),
            cheatAction("hint", "Hint", () => scene.giveHint(), { disabled: !playing }),
            cheatAction("solve", "Solve case", () => scene.cheatSolve(), { disabled: !playing }),
            cheatAction("done", "Done", () => this.shell.hideDialog("cheats"), {
              variant: "primary",
            }),
          ]),
        ],
      };
    });
  }

  cheatLevels(): CheatLevelNav {
    return this.scene.cheatLevels();
  }

  destroy(): void {}
}

function section(title: string, text: string): HTMLElement {
  return h("div", {}, h("h3", { text: title }), h("p", { text }));
}

function helpBody(): HTMLElement {
  return h(
    "div",
    { class: "shell-help" },
    section(
      "Goal",
      "Solve the campaign: 100 handcrafted cases, then endless generated cases from level 101+. Each case has seven stages in the order WHERE, WHAT, WHEN, WHO, HOW, WHY and FINAL ACCUSATION.",
    ),
    section(
      "Main Detective Board",
      "The board is your hub. Open any available stage, read the case file and jump into the Evidence Board at any time. Completed stages stay open for review.",
    ),
    section(
      "Statuses",
      "Locked, Available, In Progress, Completed, Confirmed and Incorrect. A correct puzzle answer marks a stage Completed. Link at least one evidence item to it and press Confirm to make it Confirmed.",
    ),
    section(
      "Non-linear clues",
      "Finding the broken clock during WHAT opens WHEN early. Finding a hidden note opens a lead on WHY. Earlier stages can be revisited at any time.",
    ),
    section(
      "Evidence Board",
      "Two modes: By Stage attaches evidence to a deduction; Connections links one clue to another. Both are available from the very first stage.",
    ),
    section(
      "Controls",
      "Desktop: 1-7 open a stage from the board, Enter confirms the current stage action, Backspace goes back, H help, C cheats, P pause, R restart, arrow keys scroll. On touch, the pad has Hint, Back and Confirm; use the on-screen buttons for everything else.",
    ),
    section("Fair play", "Cheats and hints mark the run assisted. Best score is only saved for clean runs."),
  );
}

export const littleDetectiveGame: GameDefinition = {
  meta: {
    id: "little-detective",
    name: "Little Detective",
    category: "puzzle",
    catLabel: "Puzzle",
    description:
      "Work a case across seven stages: map deduction, hidden objects, timelines, interrogations, elimination grids and motive linking. 100 handcrafted cases, then endless 101+.",
    modes: ["solo"],
    layouts: ["single"],
    maxPlayers: 1,
    hiddenInfo: false,
    pixelArt: true,
    hud: [
      { key: "level", label: "LEVEL", initial: "1" },
      { key: "progress", label: "PROGRESS", initial: "0/6" },
      { key: "evidence", label: "EVIDENCE", initial: "0/8" },
      { key: "score", label: "SCORE", initial: "0" },
      { key: "best", label: "BEST", initial: "—" },
      { key: "time", label: "TIME", initial: "5:00" },
      { key: "status", label: "STATUS", initial: "Ready" },
    ],
    pad: {
      dpad: true,
      actions: [
        { id: "hint", label: "Hint" },
        { id: "back", label: "Back" },
        { id: "confirm", label: "Confirm", variant: "primary" },
      ],
    },
  },
  create({ shell }) {
    return new LittleDetectiveGame(shell);
  },
};
