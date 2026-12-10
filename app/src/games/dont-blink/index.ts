import { h } from "../../app/dom";
import type { GameDefinition, GameInstance } from "../../engine/types";
import type { GameShell } from "../../shell/GameShell";
import { DontBlinkScene } from "./scene";
import type { CheatName } from "./session";

class DontBlinkGame implements GameInstance {
  readonly scenes: GameInstance["scenes"];
  private readonly shell: GameShell;
  private readonly scene: DontBlinkScene;

  constructor(shell: GameShell) {
    this.shell = shell;
    this.scene = new DontBlinkScene(shell, {
      onHelp: () => this.help(),
      onCheats: () => this.cheats(),
    });
    this.scenes = [this.scene];
  }

  pause(paused: boolean): void {
    this.scene.setPaused(paused);
  }

  restart(): void {
    this.scene.restart();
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
    const toggle = (name: CheatName, label: string): HTMLElement =>
      h(
        "button",
        {
          class: "shell-button",
          type: "button",
          onclick: () => {
            this.scene.toggleCheat(name);
            this.cheats();
          },
        },
        `${label}: ${this.scene.isCheatOn(name) ? "ON" : "OFF"}`,
      );

    this.shell.showDialog("cheats", {
      title: "Cheats",
      body: h(
        "div",
        {},
        h("p", {
          text: "Cheats are local to your screen. The clock pauses while this menu is open.",
        }),
        toggle("reveal", "Reveal target"),
        toggle("slow", "Slow watch x2.5"),
        toggle("lives", "Infinite lives"),
        toggle("auto", "Auto spot"),
        h(
          "button",
          {
            class: "shell-button",
            type: "button",
            onclick: () => {
              this.shell.hideDialog("cheats");
              this.scene.hint();
            },
          },
          "Show a hint",
        ),
      ),
    });
  }

  destroy(): void {}
}

function helpBody(): HTMLElement {
  const section = (title: string, items: string[]): HTMLElement =>
    h(
      "div",
      {},
      h("h3", { text: title }),
      h("ul", {}, items.map((item) => h("li", { text: item }))),
    );

  return h(
    "div",
    {},
    section("Goal", [
      "A grid is shown for a few seconds - memorize it.",
      "The screen blinks and exactly one cell changes: its color, its shape or its size.",
      "Tap that cell before the find timer runs out.",
    ]),
    section("Desktop", [
      "Click the changed cell, or press 1-9 to pick by index.",
      "Arrow keys / WASD move the cursor, Enter or Space confirms.",
      "H help, C cheats, R restart, P or Esc pause.",
    ]),
    section("Mobile", [
      "Tap the changed cell directly, or use the D-pad, Pick and Hint buttons.",
      "Help, cheats and pause live in the top bar.",
    ]),
    section("Rules", [
      "Every level has exactly one visible change, so it is always solvable.",
      "You have 3 lives. A wrong pick or a timeout costs one life.",
      "Clear a level to unlock the next one; progress is saved on this device.",
    ]),
    section("Campaign", [
      "100 handcrafted levels, then endless generated levels from 101.",
      "Cheats include reveal target, slow watch, infinite lives and auto spot.",
    ]),
  );
}

export const dontBlinkGame: GameDefinition = {
  meta: {
    id: "dont-blink",
    name: "Dont Blink",
    category: "educational",
    catLabel: "Educational",
    description:
      "Memorize the grid, then spot the one shape that changed after the blink. 100 handcrafted levels, then endless 101+.",
    modes: ["solo"],
    layouts: ["single"],
    maxPlayers: 1,
    hiddenInfo: false,
    hud: [
      { key: "level", label: "LEVEL", initial: "1" },
      { key: "score", label: "SCORE", initial: "0" },
      { key: "lives", label: "LIVES", initial: "3" },
      { key: "best", label: "BEST", initial: "L0" },
      { key: "time", label: "TIME", initial: "--" },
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
    return new DontBlinkGame(shell);
  },
};
