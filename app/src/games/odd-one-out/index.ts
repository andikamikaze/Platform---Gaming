import { h } from "../../app/dom";
import type { GameDefinition, GameInstance } from "../../engine/types";
import type { GameShell } from "../../shell/GameShell";
import { OddOneOutScene } from "./scene";

class OddOneOutGame implements GameInstance {
  readonly scenes: GameInstance["scenes"];
  private readonly shell: GameShell;
  private readonly scene: OddOneOutScene;

  constructor(shell: GameShell) {
    this.shell = shell;
    this.scene = new OddOneOutScene(shell, {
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
        toggle("X-ray vision", this.scene.isXray(), () => {
          this.scene.toggleXray();
          this.cheats();
        }),
        toggle("Freeze timer", this.scene.isFrozen(), () => {
          this.scene.freezeCheat();
          this.cheats();
        }),
        h(
          "button",
          {
            class: "shell-button",
            type: "button",
            onclick: () => {
              this.scene.addTimeCheat();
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
              this.scene.autoAnswer();
            },
          },
          "Auto-answer",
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
    modes: ["solo"],
    layouts: ["single"],
    maxPlayers: 1,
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
  create({ shell }) {
    return new OddOneOutGame(shell);
  },
};
