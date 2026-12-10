import { h } from "../../app/dom";
import type { GameDefinition, GameInstance } from "../../engine/types";
import type { GameShell } from "../../shell/GameShell";
import { GeographyQuizScene } from "./scene";

class GeographyQuizGame implements GameInstance {
  readonly scenes: GameInstance["scenes"];
  private readonly shell: GameShell;
  private readonly scene: GeographyQuizScene;

  constructor(shell: GameShell) {
    this.shell = shell;
    this.scene = new GeographyQuizScene(shell, {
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

  help(): void {
    this.shell.showDialog("help", {
      title: "How to play",
      wide: true,
      body: helpBody(),
      actions: [{ label: "Got it", variant: "primary" }],
    });
  }

  cheats(): void {
    const action = (label: string, run: () => void): HTMLElement =>
      h(
        "button",
        {
          class: "shell-button",
          type: "button",
          onclick: () => {
            this.shell.hideDialog("cheats");
            run();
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
          text: "Practice aids from the legacy game. Using them still follows the legacy progress rules.",
        }),
        action("Reveal answer", () => this.scene.runCheat("reveal")),
        action("Reset timer", () => this.scene.runCheat("time")),
        action("+1 correct", () => this.scene.runCheat("correct")),
        action("Skip question", () => this.scene.runCheat("skip")),
        action("Instant pass", () => this.scene.runCheat("pass")),
      ),
      actions: [{ label: "Close" }],
    });
  }

  destroy(): void {}
}

function section(title: string, items: string[]): HTMLElement {
  return h("div", {}, h("h3", { text: title }), h("ul", {}, items.map((item) => h("li", { text: item }))));
}

function helpBody(): HTMLElement {
  return h(
    "div",
    {},
    section("Rules", [
      "Each level is a geography question pack: capitals, continents and flags.",
      "10+ questions per level, each with its own countdown. A timeout counts as a wrong answer.",
      "Reach the pass mark to clear the level; the next level unlocks.",
      "Correct answers show the explanation, so you learn while you play.",
    ]),
    section("Controls", [
      "Desktop: click an answer or press 1-4. Enter / Space advances after an answer.",
      "H help, C cheats, P / Esc pause, R restart the level.",
      "Mobile: tap an answer, then use the Hint / Next buttons on the pad.",
    ]),
    section("Campaign", [
      "Levels 1-100 are the handcrafted legacy question packs.",
      "Level 101+ is the deterministic endless expedition generator.",
      "Best level and the last played level are saved in this browser.",
    ]),
    section("Cheats", [
      "Reveal answer, reset timer, +1 correct, skip question and instant pass.",
      "The clock stops while any dialog or the pause overlay is open.",
    ]),
  );
}

export const geographyQuizGame: GameDefinition = {
  meta: {
    id: "geography-quiz",
    name: "Geography Quiz",
    category: "educational",
    catLabel: "Educational",
    description: "100 curated geography levels, then endless expeditions - capitals, continents and flags.",
    modes: ["solo"],
    layouts: ["single"],
    maxPlayers: 1,
    hiddenInfo: false,
    hud: [
      { key: "level", label: "LEVEL", initial: "1" },
      { key: "question", label: "QUESTION", initial: "1/10" },
      { key: "score", label: "SCORE", initial: "0" },
      { key: "pass", label: "PASS", initial: "7" },
      { key: "time", label: "TIME", initial: "18s" },
      { key: "best", label: "BEST", initial: "\u2014" },
      { key: "status", label: "STATUS", initial: "Ready" },
    ],
    pad: {
      dpad: false,
      actions: [
        { id: "hint", label: "Hint" },
        { id: "next", label: "Next", variant: "primary" },
      ],
    },
  },
  create({ shell }) {
    return new GeographyQuizGame(shell);
  },
};
