import { h } from "../../app/dom";
import type { GameDefinition, GameInstance } from "../../engine/types";
import type { DialogAction, GameShell } from "../../shell/GameShell";
import { NumberHuntScene } from "./scene";

class NumberHuntGame implements GameInstance {
  readonly scenes: GameInstance["scenes"];
  private readonly shell: GameShell;
  private readonly scene: NumberHuntScene;

  constructor(shell: GameShell) {
    this.shell = shell;
    this.scene = new NumberHuntScene(shell, {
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
    const toggle = (label: string, on: boolean, action: () => void): DialogAction => ({
      label: `${label}: ${on ? "ON" : "OFF"}`,
      // Keep the dialog open and re-render it so the label reflects the new state.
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
        text: "Toggles apply immediately. A suggested guess is only the midpoint of the remaining range.",
      }),
      actions: [
        toggle("Reveal secret", this.scene.revealOn, () => this.scene.toggleRevealCheat()),
        toggle("Auto-narrow", this.scene.quickNarrowOn, () => this.scene.toggleQuickNarrowCheat()),
        { label: "Suggest a guess", onClick: () => this.scene.hintCheat() },
        { label: "Refill tries", onClick: () => this.scene.refillTriesCheat() },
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
    section("Desktop", [
      "Type digits 0-9, then Enter to submit. Backspace deletes the last digit.",
      "T suggests a guess, H opens help, C opens cheats, P pauses, R restarts.",
      "Start near the middle - every higher/lower hint halves what is still possible.",
    ]),
    section("Mobile", [
      "Tap the number keys, then OK. DEL removes the last digit.",
      "The pad below the board has Erase, Hint and OK.",
    ]),
    section("Rules", [
      "Every level hides one secret number inside its range and gives you a limited number of tries.",
      "A wrong guess tells you whether the secret is higher or lower and shrinks the highlighted bar.",
      "Clear 100 handcrafted campaign levels, then continue with endless generated levels from 101+.",
    ]),
    section("Progress", [
      "Clearing a level unlocks the next one. Your fewest tries per level are saved on this device.",
      "Cheats never block progress - they are there for fun.",
    ]),
  );
}

export const numberHuntGame: GameDefinition = {
  meta: {
    id: "number-hunt",
    name: "Number Hunt",
    category: "casual",
    catLabel: "Casual",
    description: "Find the secret number with higher/lower hints. 100 handcrafted levels, endless 101+.",
    modes: ["solo"],
    layouts: ["single"],
    maxPlayers: 1,
    hiddenInfo: false,
    hud: [
      { key: "level", label: "LEVEL", initial: "1/100" },
      { key: "tries", label: "TRIES", initial: "0/6" },
      { key: "left", label: "LEFT", initial: "6" },
      { key: "range", label: "RANGE", initial: "1-15" },
      { key: "secret", label: "SECRET", initial: "?" },
      { key: "best", label: "BEST", initial: "\u2014" },
      { key: "status", label: "STATUS", initial: "PLAY" },
    ],
    pad: {
      dpad: false,
      actions: [
        { id: "erase", label: "Erase", variant: "ghost" },
        { id: "hint", label: "Hint", variant: "ghost" },
        { id: "enter", label: "OK", variant: "primary" },
      ],
    },
  },
  create({ shell }) {
    return new NumberHuntGame(shell);
  },
};
