import { h } from "../../app/dom";
import type { GameDefinition, GameInstance } from "../../engine/types";
import { cheatAction, cheatSection, cheatToggle, type CheatLevelNav } from "../../shell/CheatMenu";
import type { GameShell } from "../../shell/GameShell";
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

  newGame(): void {
    this.scene.newGame();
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
    this.shell.showCheats(() => ({
      note: "Toggles apply immediately. A suggested guess is only the midpoint of the remaining range.",
      sections: [
        cheatSection("toggles", "Toggles", [
          cheatToggle("reveal", "Reveal secret", scene.revealOn, () => scene.toggleRevealCheat()),
          cheatToggle("narrow", "Auto-narrow", scene.quickNarrowOn, () =>
            scene.toggleQuickNarrowCheat(),
          ),
        ]),
        cheatSection("actions", "Actions", [
          cheatAction("suggest", "Suggest a guess", () => {
            this.shell.hideDialog("cheats");
            scene.hintCheat();
          }),
          cheatAction("refill", "Refill tries", () => {
            this.shell.hideDialog("cheats");
            scene.refillTriesCheat();
          }),
        ]),
      ],
    }));
  }

  destroy(): void {}

  cheatLevels(): CheatLevelNav {
    return this.scene.cheatLevels();
  }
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
    pixelArt: true,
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
