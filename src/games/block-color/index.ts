import { h } from "../../app/dom";
import type { GameDefinition, GameInstance } from "../../engine/types";
import { cheatAction, cheatSection, cheatToggle, type CheatLevelNav } from "../../shell/CheatMenu";
import type { GameShell } from "../../shell/GameShell";
import { ColorBlockScene } from "./scene";

class ColorBlockGame implements GameInstance {
  readonly scenes: GameInstance["scenes"];
  private readonly shell: GameShell;
  private readonly scene: ColorBlockScene;

  constructor(shell: GameShell) {
    this.shell = shell;
    this.scene = new ColorBlockScene(shell, {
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
    this.shell.showCheats(() => ({
      note: "Cheats help you test a level. Score and progress still count like the legacy game.",
      sections: [
        cheatSection("toggles", "Toggles", [
          cheatToggle("easy", "Easy pieces", this.scene.easyPieces, () => this.scene.cheatEasy()),
        ]),
        cheatSection("actions", "Actions", [
          cheatAction("wipe", "Clear board", () => this.scene.cheatWipe()),
          cheatAction("score", "+100 points", () => this.scene.cheatScore()),
          cheatAction("reroll", "New pieces", () => this.scene.cheatReroll()),
          cheatAction("best", "Best move", () => this.scene.cheatBest(), { variant: "primary" }),
        ]),
      ],
    }));
  }

  cheatLevels(): CheatLevelNav {
    return this.scene.cheatLevels();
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
      "Place pieces from the tray on the shared 9x9 grid.",
      "Fill a whole row or column to clear it and score bonus points.",
      "Score = piece size + 10 per cleared line + 5 per extra line.",
      "Each level has a goal (target score and sometimes total lines). Reach it to win.",
      "If no remaining piece fits before you reach the goal, the level is lost - retry it.",
    ]),
    section("Desktop", [
      "Click a piece in the tray, then a cell to place it.",
      "1 / 2 / 3 select a piece, arrows or WASD move the cursor.",
      "Enter or Space places, Esc clears the selection.",
      "X rotates, Z rotates back. I gives a hint.",
      "H help, C cheats, P pause, R restart, N next level after a win.",
    ]),
    section("Mobile", [
      "Tap a piece in the tray, then tap a cell on the board.",
      "Tap the rotate button before placing to turn the selected piece.",
      "The pad has a D-pad plus Place, Rotate, Piece and Hint buttons.",
      "Help, Cheats, Pause, Restart and Exit live in the top bar.",
    ]),
    section("Campaign", [
      "Levels 1-100 are the handcrafted campaign ported from the legacy game.",
      "Level 101+ is the deterministic endless generator with rising targets.",
      "Progress and the best score are saved automatically in gamespace.v2.block-color.",
    ]),
  );
}

export const colorBlockGame: GameDefinition = {
  meta: {
    id: "block-color",
    name: "Block Color",
    category: "puzzle",
    catLabel: "Puzzle",
    description:
      "Place colorful blocks on a 9x9 grid. Clear 100 handcrafted campaign levels with score and line goals, then continue in endless mode from level 101+.",
    modes: ["solo"],
    layouts: ["single"],
    maxPlayers: 1,
    hiddenInfo: false,
    pixelArt: true,
    hud: [
      { key: "level", label: "LEVEL", initial: "1/100" },
      { key: "score", label: "SCORE", initial: "0" },
      { key: "best", label: "BEST", initial: "0" },
      { key: "lines", label: "LINES", initial: "0" },
      { key: "goal", label: "GOAL", initial: "Score 60" },
      { key: "pieces", label: "PIECES", initial: "3" },
      { key: "moves", label: "MOVES", initial: "0" },
    ],
    pad: {
      dpad: true,
      actions: [
        { id: "place", label: "Place", variant: "primary" },
        { id: "rotate", label: "Rotate" },
        { id: "piece", label: "Piece" },
        { id: "hint", label: "Hint" },
      ],
    },
  },
  create({ shell }) {
    return new ColorBlockGame(shell);
  },
};
