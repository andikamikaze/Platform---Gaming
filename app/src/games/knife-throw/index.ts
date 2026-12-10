import { h } from "../../app/dom";
import type { GameDefinition, GameInstance } from "../../engine/types";
import type { DialogAction, GameShell } from "../../shell/GameShell";
import { KnifeThrowScene } from "./scene";
import type { CheatKey } from "./session";

class KnifeThrowGame implements GameInstance {
  readonly scenes: GameInstance["scenes"];
  private readonly shell: GameShell;
  private readonly scene: KnifeThrowScene;

  constructor(shell: GameShell) {
    this.shell = shell;
    this.scene = new KnifeThrowScene(shell, {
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
    const scene = this.scene;
    const toggle = (label: string, key: CheatKey): DialogAction => ({
      label: `${label}: ${scene.cheatOn(key) ? "ON" : "OFF"}`,
      close: false,
      onClick: () => {
        scene.toggleCheat(key);
        this.cheats();
      },
    });
    const grid = h(
      "div",
      {},
      h(
        "button",
        {
          class: "shell-button",
          type: "button",
          onclick: () => {
            this.shell.hideDialog("cheats");
            scene.clearBoard();
          },
        },
        "Clear board",
      ),
      h(
        "button",
        {
          class: "shell-button",
          type: "button",
          onclick: () => {
            this.shell.hideDialog("cheats");
            scene.skipLevel();
          },
        },
        "Skip level",
      ),
    );
    this.shell.showDialog("cheats", {
      title: "Cheats",
      body: h(
        "div",
        {},
        h("p", {
          class: "shell-cheat-note",
          text: "Cheats mark the run as assisted: the best score is not saved. Levels still unlock.",
        }),
        grid,
      ),
      actions: [
        toggle("Infinite lives", "lives"),
        toggle("Slow motion", "slow"),
        toggle("Auto-aim", "aim"),
        toggle("Ghost blade", "ghost"),
      ],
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
      "Throw knives into the spinning log. A knife sticks only when it lands far enough from every other blade.",
      "A collision costs a life - you have three. Fill the level's knife count to clear it.",
      "Levels 1-100 are the handcrafted campaign; 101+ is the deterministic endless generator.",
    ]),
    section("Controls", [
      "Click/tap the board, or press Space / Enter / ArrowUp, to throw.",
      "Touch pad: Throw sends a knife, Hint highlights the widest free gap.",
      "H help, C cheats, I or K hint, P pause, R restart, B show/hide pad, Esc closes dialogs.",
    ]),
    section("Tips", [
      "The log keeps spinning while you aim, so time the throw instead of rushing it.",
      "Obstacles stuck from the start count as blades: every gap must stay wide enough.",
      "Best score and campaign progress are saved under gamespace.v2.knife-throw.",
    ]),
  );
}

export const knifeThrowGame: GameDefinition = {
  meta: {
    id: "knife-throw",
    name: "Knife Throw",
    category: "action",
    catLabel: "Action",
    description:
      "Land every knife on the spinning log. Never clip a blade. 100 handcrafted levels, then endless.",
    modes: ["solo"],
    layouts: ["single"],
    maxPlayers: 1,
    hiddenInfo: false,
    hud: [
      { key: "level", label: "LEVEL", initial: "1/100" },
      { key: "lives", label: "LIVES", initial: "\u2665\u2665\u2665" },
      { key: "score", label: "SCORE", initial: "0" },
      { key: "knives", label: "KNIVES", initial: "0/3" },
      { key: "best", label: "BEST", initial: "0" },
      { key: "status", label: "STATUS", initial: "Ready" },
    ],
    pad: {
      dpad: false,
      actions: [
        { id: "throw", label: "Throw", variant: "primary" },
        { id: "hint", label: "Hint", variant: "ghost" },
      ],
    },
  },
  create({ shell }) {
    return new KnifeThrowGame(shell);
  },
};
