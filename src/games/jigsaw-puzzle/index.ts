import { h } from "../../app/dom";
import type { GameDefinition, GameInstance } from "../../engine/types";
import { cheatAction, cheatSection, type CheatLevelNav } from "../../shell/CheatMenu";
import type { GameShell } from "../../shell/GameShell";
import { JigsawScene } from "./scene";

class JigsawPuzzleGame implements GameInstance {
  readonly scenes: GameInstance["scenes"];
  private readonly shell: GameShell;
  private readonly scene: JigsawScene;

  constructor(shell: GameShell) {
    this.shell = shell;
    this.scene = new JigsawScene(shell, {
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
      note: "Testing helpers. Finishing with a cheat does not save progress or a best score.",
      sections: [
        cheatSection("actions", "Actions", [
          cheatAction("peek", "Reveal / hide picture", () => run(() => this.scene.togglePeek())),
          cheatAction("straighten", "Straighten all", () => run(() => this.scene.straightenCheat())),
          cheatAction("place", "Place one", () => run(() => this.scene.placeOneCheat())),
          cheatAction("finish", "Finish level", () => run(() => this.scene.finishCheat()), {
            variant: "primary",
          }),
          cheatAction("misses", "Clear misses", () => run(() => this.scene.clearMissesCheat())),
          cheatAction("skip", "Skip level", () => run(() => this.scene.skipLevel())),
        ]),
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
      "Rebuild the picture by placing every piece in its correct cell.",
      "A reference picture appears before every level.",
    ]),
    section("Desktop", [
      "Pick a piece from the tray, then click a grid cell to place it.",
      "X or right click on a piece rotates it 90 degrees (rotation levels).",
      "V peeks at the full picture, I highlights the next piece's cell.",
      "Arrows move the cursor, Enter places, R restarts, H opens help, C opens cheats, P pauses.",
    ]),
    section("Mobile", [
      "Tap a piece, then tap a cell. Tap the selected piece again to deselect.",
      "The pad carries Rotate, Peek, Hint, Clear and the D-pad.",
    ]),
    section("Rules", [
      "A piece only fits its home cell and only while upright.",
      "A wrong cell or angle counts as a miss and keeps the piece in the tray.",
      "Finish the picture to unlock the next level.",
    ]),
    section("Campaign", [
      "Levels 1-100 are the handcrafted pictures from the original game.",
      "Level 101+ is a deterministic endless run with growing boards.",
      "Progress, best level and best score are saved on this device.",
    ]),
  );
}

export const jigsawPuzzleGame: GameDefinition = {
  meta: {
    id: "jigsaw-puzzle",
    name: "Jigsaw Puzzle",
    category: "puzzle",
    catLabel: "Puzzle",
    description:
      "Rebuild the picture piece by piece. 100 handcrafted pictures, then an endless run from 101.",
    modes: ["solo"],
    layouts: ["single"],
    maxPlayers: 1,
    pixelArt: true,
    hiddenInfo: false,
    hud: [
      { key: "level", label: "LEVEL", initial: "1/100" },
      { key: "score", label: "SCORE", initial: "0" },
      { key: "best", label: "BEST", initial: "-" },
      { key: "time", label: "TIME", initial: "0:00" },
      { key: "grid", label: "GRID", initial: "3 x 2" },
      { key: "placed", label: "PLACED", initial: "0/6" },
      { key: "misses", label: "MISSES", initial: "0" },
    ],
    pad: {
      dpad: true,
      actions: [
        { id: "rotate", label: "Rotate", variant: "primary" },
        { id: "peek", label: "Peek" },
        { id: "hint", label: "Hint" },
        { id: "clear", label: "Clear", variant: "ghost" },
      ],
    },
  },
  create({ shell }) {
    return new JigsawPuzzleGame(shell);
  },
};
