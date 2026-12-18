import { h } from "../../app/dom";
import type { GameDefinition, GameInstance } from "../../engine/types";
import { cheatAction, cheatSection, type CheatLevelNav } from "../../shell/CheatMenu";
import type { GameShell } from "../../shell/GameShell";
import { TangramScene } from "./scene";

class TangramGame implements GameInstance {
  readonly scenes: GameInstance["scenes"];
  private readonly shell: GameShell;
  private readonly scene: TangramScene;

  constructor(shell: GameShell) {
    this.shell = shell;
    this.scene = new TangramScene(shell, {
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
    const run = (action: () => void): void => {
      this.shell.hideDialog("cheats");
      action();
    };
    this.shell.showCheats({
      note: "Testing helpers. Solving with a cheat does not save progress or a best score.",
      sections: [
        cheatSection("actions", "Actions", [
          cheatAction("solve", "Solve level", () => run(() => this.scene.solveCheat())),
          cheatAction("hint", "Show a hint", () => run(() => this.scene.showHint())),
          cheatAction("skip", "Skip level", () => run(() => this.scene.skipLevel())),
          cheatAction("unlock", "Unlock all levels", () => run(() => this.scene.unlockAllCheat())),
          cheatAction("reset", "Reset progress", () => run(() => this.scene.resetProgressCheat())),
        ]),
      ],
    });
  }

  cheatLevels(): CheatLevelNav {
    return this.scene.cheatLevels();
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
      "Fill the silhouette completely using every piece.",
      "Pieces cannot overlap, stick outside the outline, or leave gaps.",
      "Any valid arrangement that fills the silhouette is accepted.",
    ]),
    section("Desktop", [
      "Drag a piece to move it.",
      "R or the Rotate button turns the selected piece 45 degrees.",
      "F or the Flip button mirrors a flippable piece.",
      "Ctrl/Cmd+Z undoes, I shows a hint, H opens help, C opens cheats, P pauses.",
    ]),
    section("Mobile", [
      "Drag pieces with touch.",
      "Double-tap a piece to rotate it.",
      "The pad carries Rotate, Flip, Undo, Hint and Reset.",
    ]),
    section("Rules", [
      "Easy levels rotate in 90 degree steps; the other packs use 45 degree steps.",
      "Pieces snap into place when they are close to a correct slot.",
      "Hints point at one piece that is not in place yet, three per level.",
    ]),
    section("Campaign", [
      "Levels 1-100 are handcrafted in four packs: Easy, Medium, Hard and Very Hard.",
      "Level 101+ is a deterministic endless generator.",
      "Progress and the best score are saved automatically.",
    ]),
  );
}

export const tangramGame: GameDefinition = {
  meta: {
    id: "tangram",
    name: "Tangram",
    category: "puzzle",
    catLabel: "Puzzle",
    description:
      "Arrange geometric pieces to fill the silhouette. 100 handcrafted levels + endless from 101.",
    modes: ["solo"],
    layouts: ["single"],
    maxPlayers: 1,
    hiddenInfo: false,
    pixelArt: true,
    hud: [
      { key: "level", label: "LEVEL", initial: "1/100" },
      { key: "pack", label: "PACK", initial: "Easy" },
      { key: "hints", label: "HINTS", initial: "3" },
      { key: "score", label: "SCORE", initial: "-" },
      { key: "best", label: "BEST", initial: "-" },
      { key: "time", label: "TIME", initial: "0:00" },
      { key: "moves", label: "MOVES", initial: "0" },
    ],
    pad: {
      dpad: false,
      actions: [
        { id: "rotate", label: "Rotate", variant: "primary" },
        { id: "flip", label: "Flip" },
        { id: "undo", label: "Undo" },
        { id: "hint", label: "Hint" },
        { id: "reset", label: "Reset", variant: "ghost" },
      ],
    },
  },
  create({ shell }) {
    return new TangramGame(shell);
  },
};
