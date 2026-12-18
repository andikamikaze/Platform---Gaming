/*
 * Word Search game definition: wires the legacy campaign rules into the
 * shared GameShell (HUD chips, dialogs, pause, touch pad) and the Phaser scene.
 */
import { h } from "../../app/dom";
import type { RoomContext } from "../../core/rooms/types";
import type { RaceQuizGame } from "../../core/rooms/race-quiz";
import type { GameDefinition, GameInstance } from "../../engine/types";
import { RaceQuizScene, mountRace } from "../../shell/RaceQuizScene";
import { cheatAction, cheatSection, cheatToggle, type CheatLevelNav } from "../../shell/CheatMenu";
import type { GameShell } from "../../shell/GameShell";
import type { WordSearchLevel } from "./levels";
import { SEARCH_ADAPTER, SEARCH_RACE } from "./online";
import { WordSearchScene } from "./scene";

class WordSearchGame implements GameInstance {
  readonly scenes: GameInstance["scenes"];
  private readonly shell: GameShell;
  private readonly scene: WordSearchScene | null;
  private readonly race: RaceQuizGame<WordSearchLevel, string> | null;
  private readonly raceScene: RaceQuizScene<WordSearchLevel, string> | null;

  constructor(shell: GameShell, room?: RoomContext) {
    this.shell = shell;
    if (room) {
      this.scene = null;
      const mounted = mountRace(shell, room, SEARCH_RACE, SEARCH_ADAPTER);
      this.race = mounted.race;
      this.raceScene = mounted.scene;
      this.scenes = [mounted.scene];
    } else {
      this.race = null;
      this.raceScene = null;
      this.scene = new WordSearchScene(shell, {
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
    this.shell.showCheats(() => ({
      note: "Casual helpers ported from the legacy game. Reveal is local-only; the other actions play the level for you.",
      sections: [
        cheatSection("toggles", "Toggles", [
          cheatToggle("reveal", "Reveal hidden words", scene.isRevealed(), () =>
            scene.toggleRevealCheat(),
          ),
        ]),
        cheatSection("actions", "Actions", [
          cheatAction("hint", "Hint now", () => {
            this.shell.hideDialog("cheats");
            scene.hintNow();
          }),
          cheatAction("auto", "Auto-find one word", () => {
            this.shell.hideDialog("cheats");
            scene.autoFindCheat();
          }),
          cheatAction(
            "solve",
            "Solve everything",
            () => {
              this.shell.hideDialog("cheats");
              scene.solveCheat();
            },
            { variant: "primary" },
          ),
        ]),
      ],
    }));
  }

  cheatLevels(): CheatLevelNav {
    if (!this.scene) {
      return {
        level: 1,
        disabled: true,
        hint: "Level jumps are unavailable in room races.",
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
      "Find all hidden words in the 10x10 grid. Words run in straight lines - across, down or diagonally - and may read backwards.",
      "Complete 100 handcrafted levels, then continue into the endless generated campaign from 101+.",
    ]),
    section("Selecting a word", [
      "Drag from the first letter to the last, or tap the first letter and then the last.",
      "The start cell gets a navy corner square and the far end an arrow marker; the pad cursor is marked by corner ticks outside its cell.",
      "Only straight lines count. A correct line marks the word as found, stamped with a tick in the list and a green line on the grid.",
      "A wrong line counts as a miss; a non-straight line is rejected without a miss.",
    ]),
    section("Hints", [
      "After two misses in a row a hint reveals where one hidden word starts; that cell gets corner brackets and a diamond marker.",
      "Finding a word resets your misses. Hints also appear in the side list.",
    ]),
    section("Desktop", [
      "Arrow keys or WASD move the cursor; Enter or Space sets the start, then the end.",
      "Backspace or X cancels the selection.",
      "H help, C cheats, P pause, R restart, G toggles the touch pad.",
    ]),
    section("Mobile", [
      "Drag on the grid, or tap the first letter then the last.",
      "The pad arrows move the cursor; OK sets start/end, Cancel clears the selection, Hint reveals a word start.",
    ]),
    section("Campaign", [
      "Levels 1-100 are the handcrafted legacy campaign.",
      "Level 101+ is a deterministic endless generator.",
      "Progress and best times are saved automatically in gamespace.v2.word-search.",
    ]),
  );
}

export const wordSearchGame: GameDefinition = {
  meta: {
    id: "word-search",
    name: "Word Search",
    category: "words",
    catLabel: "Word",
    description:
      "Find hidden words in a 10x10 grid across 100 handcrafted levels, then endless generated levels from 101+. Drag, tap or use the keyboard.",
    modes: ["solo", "room"],
    layouts: ["single"],
    pixelArt: true,
    maxPlayers: 4,
    hiddenInfo: false,
    hud: [
      { key: "level", label: "LEVEL", initial: "1/100" },
      { key: "found", label: "FOUND", initial: "0/6" },
      { key: "time", label: "TIME", initial: "0:00" },
      { key: "best", label: "BEST", initial: "—" },
      { key: "status", label: "STATUS", initial: "Playing" },
    ],
    pad: {
      dpad: true,
      actions: [
        { id: "ok", label: "OK", variant: "primary" },
        { id: "cancel", label: "Cancel", variant: "ghost" },
        { id: "hint", label: "Hint", variant: "ghost" },
      ],
    },
  },
  create({ shell, room }) {
    return new WordSearchGame(shell, room);
  },
};
