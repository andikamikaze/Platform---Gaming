import { h } from "../../app/dom";
import type { GameDefinition, GameInstance } from "../../engine/types";
import type { GameShell } from "../../shell/GameShell";
import { Target24Scene } from "./scene";

class Target24Game implements GameInstance {
  readonly scenes: GameInstance["scenes"];
  private readonly shell: GameShell;
  private readonly scene: Target24Scene;

  constructor(shell: GameShell) {
    this.shell = shell;
    this.scene = new Target24Scene(shell, {
      onHelp: () => this.help(),
      onCheats: () => this.cheats(),
    });
    this.scenes = [this.scene];
  }

  pause(paused: boolean): void {
    this.scene.setPaused(paused);
  }

  restart(): void {
    this.scene.restartRun();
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
          cheat("Hint", () => this.scene.doHint()),
          cheat("Solve puzzle", () => this.scene.solveCheat()),
          cheat("Reset timer", () => this.scene.resetTimerCheat()),
          cheat("+1 level", () => this.scene.levelUpCheat()),
          cheat("Reveal solution", () => this.scene.revealCheat()),
          cheat("Go to level 100", () => this.scene.gotoLevelCheat(100)),
        ),
      ),
    });
  }

  destroy(): void {}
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
    modes: ["solo"],
    layouts: ["single"],
    maxPlayers: 1,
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
  create({ shell }) {
    return new Target24Game(shell);
  },
};
