/*
 * Word Search game definition: wires the legacy campaign rules into the
 * shared GameShell (HUD chips, dialogs, pause, touch pad) and the Phaser scene.
 */
import { h } from "../../app/dom";
import type { GameDefinition, GameInstance } from "../../engine/types";
import type { GameShell } from "../../shell/GameShell";
import { WordSearchScene } from "./scene";

class WordSearchGame implements GameInstance {
  readonly scenes: GameInstance["scenes"];
  private readonly shell: GameShell;
  private readonly scene: WordSearchScene;

  constructor(shell: GameShell) {
    this.shell = shell;
    this.scene = new WordSearchScene(shell, {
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
    const revealed = this.scene.isRevealed();
    this.shell.showDialog("cheats", {
      title: "Cheats",
      body: h("p", {
        class: "shell-cheat-note",
        text: "Casual helpers ported from the legacy game. Reveal is local-only; the other actions play the level for you.",
      }),
      actions: [
        {
          label: revealed ? "Reveal hidden words: ON" : "Reveal hidden words: OFF",
          onClick: () => {
            this.scene.toggleRevealCheat();
            this.cheats();
          },
        },
        { label: "Hint now", onClick: () => this.scene.hintNow() },
        { label: "Auto-find one word", onClick: () => this.scene.autoFindCheat() },
        { label: "Solve everything", variant: "primary", onClick: () => this.scene.solveCheat() },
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
    section("Goal", [
      "Find all hidden words in the 10x10 grid. Words run in straight lines - across, down or diagonally - and may read backwards.",
      "Complete 100 handcrafted levels, then continue into the endless generated campaign from 101+.",
    ]),
    section("Selecting a word", [
      "Drag from the first letter to the last, or tap the first letter and then the last.",
      "Only straight lines count. A correct line marks the word as found.",
      "A wrong line counts as a miss; a non-straight line is rejected without a miss.",
    ]),
    section("Hints", [
      "After two misses in a row a hint reveals where one hidden word starts; the first cell pulses amber.",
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
    modes: ["solo"],
    layouts: ["single"],
    maxPlayers: 1,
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
  create({ shell }) {
    return new WordSearchGame(shell);
  },
};
