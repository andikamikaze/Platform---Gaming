/*
 * Crossword game definition: wires the legacy campaign rules into the
 * shared GameShell (HUD chips, dialogs, pause, touch pad) and the Phaser scene.
 */
import { h } from "../../app/dom";
import type { RoomContext } from "../../core/rooms/types";
import type { RaceQuizGame } from "../../core/rooms/race-quiz";
import type { GameDefinition, GameInstance } from "../../engine/types";
import { RaceQuizScene, mountRace } from "../../shell/RaceQuizScene";
import { cheatAction, cheatSection, type CheatLevelNav } from "../../shell/CheatMenu";
import type { GameShell } from "../../shell/GameShell";
import type { CrosswordSlot } from "./logic";
import { CROSSWORD_ADAPTER, CROSSWORD_RACE } from "./online";
import { CrosswordMiniScene } from "./scene";

class CrosswordMiniGame implements GameInstance {
  readonly scenes: GameInstance["scenes"];
  private readonly shell: GameShell;
  private readonly scene: CrosswordMiniScene | null;
  private readonly race: RaceQuizGame<CrosswordSlot, string> | null;
  private readonly raceScene: RaceQuizScene<CrosswordSlot, string> | null;

  constructor(shell: GameShell, room?: RoomContext) {
    this.shell = shell;
    if (room) {
      this.scene = null;
      const mounted = mountRace(shell, room, CROSSWORD_RACE, CROSSWORD_ADAPTER);
      this.race = mounted.race;
      this.raceScene = mounted.scene;
      this.scenes = [mounted.scene];
    } else {
      this.race = null;
      this.raceScene = null;
      this.scene = new CrosswordMiniScene(shell, {
        onHelp: () => this.help(),
        onCheats: () => this.cheats(),
      });
      this.scenes = [this.scene];
    }
  }

  startRoom(): void {
    this.race?.start();
  }

  pause(paused: boolean): void {
    if (this.raceScene) this.raceScene.setPaused(paused);
    else this.scene?.setPaused(paused);
  }

  restart(): void {
    if (this.race) this.race.rematch();
    else this.scene?.restartLevel();
  }

  newGame(): void {
    if (this.race) return;
    this.scene?.newGame();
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
    if (this.race) {
      this.shell.showCheats({
        note: "Cheats are disabled in online rooms.",
        sections: [
          cheatSection("online", "Online", [
            cheatAction("close", "Close", () => this.shell.hideDialog("cheats")),
          ]),
        ],
      });
      return;
    }
    const scene = this.scene;
    if (!scene) return;
    this.shell.showCheats({
      note: "Assists flag the run: it still unlocks the next level, but the best score is not saved.",
      sections: [
        cheatSection("actions", "Actions", [
          cheatAction("letter", "Reveal letter", () => {
            this.shell.hideDialog("cheats");
            scene.hint();
          }),
          cheatAction("word", "Reveal word", () => {
            this.shell.hideDialog("cheats");
            scene.revealWordCheat();
          }),
          cheatAction("peek", "Peek (2s)", () => {
            this.shell.hideDialog("cheats");
            scene.peekCheat();
          }),
          cheatAction(
            "solve",
            "Solve grid",
            () => {
              this.shell.hideDialog("cheats");
              scene.solveCheat();
            },
            { variant: "primary" },
          ),
        ]),
      ],
    });
  }

  cheatLevels(): CheatLevelNav {
    if (this.race || !this.scene) {
      return {
        level: 1,
        disabled: true,
        hint: "Cheats are disabled in online rooms.",
        select: () => {},
        next: () => {},
        prev: () => {},
      };
    }
    return this.scene.cheatLevels();
  }

  destroy(): void {
    this.race?.destroy();
  }
}

function helpBody(): HTMLElement {
  const section = (title: string, items: string[]): HTMLElement =>
    h("div", {}, h("h3", { text: title }), h("ul", {}, items.map((item) => h("li", { text: item }))));

  return h(
    "div",
    {},
    section("Goal", [
      "Fill every white square of the 5x5 grid using the Across and Down clues.",
      "The grid numbers match the clue numbers; black squares are not playable.",
    ]),
    section("Desktop", [
      "Arrow keys move around the grid; click a cell or a clue number to select it.",
      "Type A-Z to place a letter. A correct letter locks in and scores one point.",
      "Enter or Space switches Across/Down; Tab jumps to the next word; Backspace steps back.",
      "Shift+H help, Shift+C cheats, Shift+P pause, Shift+R restart while typing letters.",
      "H, C, P and R work without Shift when you are not typing a letter.",
    ]),
    section("Mobile", [
      "Tap a cell, then tap letters on the on-screen keyboard.",
      "Word jumps to the next clue and Del steps back, on both the keyboard and the pad.",
      "The pad arrows move around the grid; Dir switches Across/Down, Word jumps to the next clue.",
      "Keys toggles the on-screen keyboard; Hint reveals one letter.",
    ]),
    section("Rules", [
      "This is a singleplayer puzzle - no bot and no turns to wait for.",
      "A wrong letter is marked briefly and counts as a miss; try again in the same cell.",
      "The puzzle is complete when every white cell is filled.",
    ]),
    section("Campaign", [
      "Levels 1-100 are handcrafted grids; 101+ is the endless generated campaign.",
      "Progress and best scores are saved automatically in gamespace.v2.crossword.",
    ]),
  );
}

export const crosswordMiniGame: GameDefinition = {
  meta: {
    id: "crossword",
    name: "Crossword",
    category: "words",
    catLabel: "Word",
    description:
      "Solve a 5x5 mini crossword at your own pace, one letter at a time. 100 handcrafted grids, then endless 101+.",
    modes: ["solo", "room"],
    layouts: ["single"],
    pixelArt: true,
    maxPlayers: 4,
    hiddenInfo: false,
    hud: [
      { key: "level", label: "LEVEL", initial: "1/100" },
      { key: "letters", label: "LETTERS", initial: "0" },
      { key: "misses", label: "MISSES", initial: "0" },
      { key: "left", label: "LEFT", initial: "0" },
      { key: "best", label: "BEST", initial: "—" },
      { key: "status", label: "STATUS", initial: "Solving" },
    ],
    pad: {
      dpad: true,
      actions: [
        { id: "dir", label: "Dir", variant: "ghost" },
        { id: "next", label: "Word", variant: "ghost" },
        { id: "del", label: "Del", variant: "ghost" },
        { id: "hint", label: "Hint", variant: "ghost" },
        { id: "keys", label: "Keys", variant: "primary" },
      ],
    },
  },
  create({ shell, room }) {
    return new CrosswordMiniGame(shell, room);
  },
};
