import { h } from "../../app/dom";
import type { GameDefinition, GameInstance } from "../../engine/types";
import { cheatAction, cheatSection, type CheatLevelNav } from "../../shell/CheatMenu";
import type { GameShell } from "../../shell/GameShell";
import { NumberLinkScene } from "./scene";

class NumberLinkGame implements GameInstance {
  readonly scenes: GameInstance["scenes"];
  private readonly shell: GameShell;
  private readonly scene: NumberLinkScene;

  constructor(shell: GameShell) {
    this.shell = shell;
    this.scene = new NumberLinkScene(shell, {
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
    const close = (run: () => void): void => {
      this.shell.hideDialog("cheats");
      run();
    };
    this.shell.showCheats({
      note: "Any cheat makes this run worth one star. Best times only count without cheats.",
      sections: [
        cheatSection("actions", "Actions", [
          cheatAction("hint", "Hint", () => close(() => scene.hint())),
          cheatAction("reveal", "Reveal one path", () => close(() => scene.revealPath())),
          cheatAction("solution", "Show solution", () => close(() => scene.showSolution())),
          cheatAction("reset", "Reset progress", () => close(() => this.confirmResetProgress())),
        ]),
      ],
    });
  }

  private confirmResetProgress(): void {
    this.shell.showDialog("reset-progress", {
      title: "Reset progress?",
      body: "All stars, unlocked levels and best times for Number Link will be cleared.",
      actions: [
        { label: "Cancel" },
        { label: "Reset", variant: "primary", onClick: () => this.scene.resetProgress() },
      ],
    });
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
    section("Goal", [
      "Every number appears twice: connect the matching pair with one continuous path.",
      "Link every pair to clear the level.",
    ]),
    section("Rules", [
      "Paths move up, down, left or right only.",
      "Paths cannot cross, overlap, or pass through black blocked cells.",
      "Drawing over another path cuts it at the point you touch.",
    ]),
    section("Controls", [
      "Drag from a number to its twin. Tap a number to clear its path.",
      "Use Undo, Reset or Hint when stuck; the pad has Draw, Undo, Hint and Reset.",
      "Keyboard: H help, C cheats, U undo, P or Esc pause, R restart, N next level after a win.",
    ]),
    section("Campaign", [
      "Levels 1-100 are the handcrafted legacy campaign.",
      "Level 101+ is a deterministic endless campaign.",
      "Three stars: win, no cheats, and finish under the target time.",
    ]),
  );
}

export const numberLinkGame: GameDefinition = {
  meta: {
    id: "number-link",
    name: "Number Link",
    category: "puzzle",
    catLabel: "Puzzle",
    description:
      "Connect matching numbers with non-crossing paths. 100 handcrafted levels, endless 101+.",
    modes: ["solo"],
    layouts: ["single"],
    maxPlayers: 1,
    hiddenInfo: false,
    pixelArt: true,
    hud: [
      { key: "level", label: "LEVEL", initial: "1/100" },
      { key: "tier", label: "TIER", initial: "Easy" },
      { key: "time", label: "TIME", initial: "0:00" },
      { key: "moves", label: "MOVES", initial: "0" },
      { key: "linked", label: "LINKED", initial: "0/0" },
      { key: "hints", label: "HINTS", initial: "0" },
      { key: "best", label: "BEST", initial: "\u2605 0" },
    ],
    pad: {
      dpad: true,
      actions: [
        { id: "act", label: "Draw", variant: "primary" },
        { id: "undo", label: "Undo", variant: "ghost" },
        { id: "hint", label: "Hint", variant: "ghost" },
        { id: "reset", label: "Reset", variant: "ghost" },
      ],
    },
  },
  create({ shell }) {
    return new NumberLinkGame(shell);
  },
};
