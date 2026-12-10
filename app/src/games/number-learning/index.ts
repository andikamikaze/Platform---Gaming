/*
 * Number Learning game definition: wires the legacy lesson rules into the
 * shared GameShell (HUD chips, dialogs, pause, touch pad) and the Phaser scene.
 */
import { h } from "../../app/dom";
import type { GameDefinition, GameInstance } from "../../engine/types";
import type { DialogAction, GameShell } from "../../shell/GameShell";
import { QUESTIONS } from "./logic";
import { CAMPAIGN_LEVELS } from "./levels";
import { NumberLearningScene } from "./scene";

class NumberLearningGame implements GameInstance {
  readonly scenes: GameInstance["scenes"];
  private readonly shell: GameShell;
  private readonly scene: NumberLearningScene;

  constructor(shell: GameShell) {
    this.shell = shell;
    this.scene = new NumberLearningScene(shell, {
      onHelp: () => this.help(),
      onCheats: () => this.cheats(),
    });
    this.scenes = [this.scene];
  }

  shouldShowHelp(): boolean {
    return this.scene.shouldShowHelp();
  }

  pause(paused: boolean): void {
    this.scene.setPaused(paused);
  }

  restart(): void {
    this.scene.restartLevel();
  }

  help(): void {
    this.shell.hideDialog("cheats");
    this.scene.markHelpSeen();
    this.shell.showDialog("help", {
      title: "How to play",
      wide: true,
      body: helpBody(),
      actions: [{ label: "Got it", variant: "primary" }],
    });
  }

  cheats(): void {
    this.shell.hideDialog("help");
    const scene = this.scene;
    const toggle = (label: string, on: boolean, action: () => void): DialogAction => ({
      label: `${label}: ${on ? "ON" : "OFF"}`,
      close: false,
      onClick: () => {
        action();
        this.cheats();
      },
    });

    this.shell.showDialog("cheats", {
      title: "Cheats",
      body: h("p", {
        class: "shell-cheat-note",
        text: "Cheats are free helpers in this solo learning game - they never block progress, but a cheated run is not saved as a record.",
      }),
      actions: [
        toggle("Reveal answer", scene.isRevealOn(), () => scene.toggleReveal()),
        toggle("Unlimited lives", scene.isLivesOn(), () => scene.toggleLives()),
        toggle("Auto answer", scene.isAutoOn(), () => scene.toggleAuto()),
        { label: "Solve this question", onClick: () => scene.solveCheat() },
        { label: "Skip question", onClick: () => scene.skipCheat() },
        {
          label: "Turn all off",
          onClick: () => {
            scene.clearCheats();
            this.cheats();
          },
        },
      ],
    });
  }

  destroy(): void {
    for (const name of ["help", "cheats", "result"]) this.shell.hideDialog(name);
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
      `Answer ${QUESTIONS} number questions in a row. A correct answer scores +1 point.`,
      "A wrong answer costs one of your 3 hearts. The run ends when the questions are done or the hearts are gone.",
      "Pass a level with at least 60% correct (8 of 12) to unlock the next one.",
    ]),
    section("Question types", [
      "Count shapes, read a number word, or choose the word for a number.",
      "Pick the dot group, complete a missing number, or compare two dot sides.",
      "Add two groups, count Rupiah coins and notes, or type the number yourself.",
    ]),
    section("Typing answers", [
      "On Tulis Angka questions tap the number pad (or press 0-9), Backspace deletes, Enter or Jawab submits.",
      "You can type at most two digits, then submit.",
    ]),
    section("Desktop", [
      "Keys 1-4 pick an answer; arrow keys move the focus; Enter or Space confirms.",
      "H help, C cheats, P/Esc pause, R restart.",
    ]),
    section("Mobile", [
      "Tap an answer, or use the pad: arrows move, Pick confirms, Hint helps, Skip passes.",
      "The number pad on the board is touch friendly for Tulis Angka questions.",
    ]),
    section("Campaign", [
      `Levels 1-${CAMPAIGN_LEVELS} are the handcrafted legacy lesson sets.`,
      `Level ${CAMPAIGN_LEVELS + 1}+ continues with the deterministic endless generator.`,
      "Progress and the best level are saved in gamespace.v2.number-learning.",
    ]),
  );
}

export const numberLearningGame: GameDefinition = {
  meta: {
    id: "number-learning",
    name: "Number Learning",
    category: "educational",
    catLabel: "Educational",
    description:
      "Practice numbers: count shapes, read and write number words, complete sequences, add, compare and count Rupiah. 100 handcrafted levels, then endless 101+.",
    modes: ["solo"],
    layouts: ["single"],
    maxPlayers: 1,
    hiddenInfo: false,
    hud: [
      { key: "level", label: "LEVEL", initial: "1/100" },
      { key: "question", label: "SOAL", initial: `1/${QUESTIONS}` },
      { key: "score", label: "SCORE", initial: "0" },
      { key: "lives", label: "LIVES", initial: "3" },
      { key: "best", label: "BEST", initial: "\u2014" },
      { key: "status", label: "STATUS", initial: "Jawab" },
    ],
    pad: {
      dpad: true,
      actions: [
        { id: "ok", label: "Pick", variant: "primary" },
        { id: "hint", label: "Hint", variant: "ghost" },
        { id: "skip", label: "Skip", variant: "ghost" },
      ],
    },
  },
  create({ shell }) {
    const game = new NumberLearningGame(shell);
    if (game.shouldShowHelp()) game.help();
    return game;
  },
};
