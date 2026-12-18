import { h } from "../../app/dom";
import type { GameDefinition, GameInstance } from "../../engine/types";
import { cheatAction, cheatSection, cheatToggle, type CheatLevelNav } from "../../shell/CheatMenu";
import type { GameShell } from "../../shell/GameShell";
import { BlockShiftScene } from "./scene";

class BlockShiftGame implements GameInstance {
  readonly scenes: GameInstance["scenes"];
  private readonly shell: GameShell;
  private readonly scene: BlockShiftScene;

  constructor(shell: GameShell) {
    this.shell = shell;
    this.scene = new BlockShiftScene(shell, {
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
      note: "Cheat runs are not saved as personal bests or campaign progress.",
      sections: [
        cheatSection("toggles", "Toggles", [
          cheatToggle("hint", "Hint path", this.scene.hintOn, () => this.scene.toggleHint()),
          cheatToggle("ghost", "Target outline", this.scene.ghostOn, () => this.scene.toggleGhost()),
        ]),
        cheatSection("moves", "Moves", [
          cheatAction("next", "Run next best move", () => this.scene.autoStep()),
          cheatAction("undo", "Undo last move", () => this.scene.undo()),
          cheatAction("limit", "+20 move limit", () => this.scene.addLimit()),
          cheatAction("solve", "Solve level", () => this.scene.solveNow(), { variant: "primary" }),
        ]),
        cheatSection("campaign", "Campaign", [
          cheatAction("classic", "Jump to Classic campaign", () => this.scene.jumpToMode("classic")),
          cheatAction("pro", "Jump to Pro campaign", () => this.scene.jumpToMode("pro")),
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
      "Slide the blocking pieces around and bring the yellow target to the exit zone in the bottom-middle (the notched door).",
      "Pieces only slide in straight lines; they never rotate. Other pieces are pure obstacles.",
      "Classic: one yellow 2x2 block has to land on the exit. Pro: two yellow 1x2 bars have to fill the exit.",
    ]),
    section("Moving", [
      "Drag a piece towards an empty cell, or tap a piece and then tap a green target.",
      "Arrow keys or WASD move the selected piece; Tab cycles the selection.",
      "You lose when the move limit runs out or nothing can move any more.",
    ]),
    section("Campaign", [
      "Levels 1-70 are Classic, 71-100 are Pro, and 101+ is the deterministic endless campaign.",
      "Best move count per level and campaign progress are saved automatically.",
      "Use [ and ] to move between levels; the Mode jump lives in Cheats.",
    ]),
    section("Shortcuts", [
      "Z undo, R restart, H help, C cheats, P pause, [ / ] previous / next level.",
      "On touch screens the pad moves the selected piece and offers Select, Hint and Undo.",
    ]),
    section("Cheats and hints", [
      "Hint shows the next move of a known solution; the other cheats are in the Cheats dialog.",
      "Cheat runs never update the best score or unlock progress.",
    ]),
  );
}

export const blockShiftGame: GameDefinition = {
  meta: {
    id: "block-shift",
    name: "Block Shift",
    category: "puzzle",
    catLabel: "Puzzle",
    description:
      "Slide blocking pieces and bring the yellow target to the bottom-middle exit. 100 handcrafted levels, endless 101+.",
    modes: ["solo"],
    layouts: ["single"],
    maxPlayers: 1,
    hiddenInfo: false,
    pixelArt: true,
    hud: [
      { key: "level", label: "LEVEL", initial: "1/100" },
      { key: "mode", label: "MODE", initial: "Classic" },
      { key: "moves", label: "MOVES", initial: "0/0" },
      { key: "par", label: "PAR", initial: "\u2014" },
      { key: "best", label: "BEST", initial: "\u2014" },
      { key: "time", label: "TIME", initial: "0:00" },
    ],
    pad: {
      dpad: true,
      actions: [
        { id: "select", label: "Select", variant: "primary" },
        { id: "hint", label: "Hint", variant: "ghost" },
        { id: "undo", label: "Undo", variant: "ghost" },
      ],
    },
  },
  create({ shell }) {
    return new BlockShiftGame(shell);
  },
};
