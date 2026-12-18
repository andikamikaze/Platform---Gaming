/*
 * Word Finder game definition: wires the wheel/crossword rules into the
 * shared GameShell (HUD chips, dialogs, pause, touch pad) and the Phaser scene.
 */
import { h } from "../../app/dom";
import { settingsStore } from "../../core/stores/settings";
import type { GameDefinition, GameInstance } from "../../engine/types";
import { cheatAction, cheatSection, type CheatLevelNav } from "../../shell/CheatMenu";
import type { GameShell } from "../../shell/GameShell";
import { WordFinderScene } from "./scene";
import { HINT_LETTER_COST, HINT_WORD_COST } from "./session";

const LEVELS_PER_PAGE = 30;

class WordFinderGame implements GameInstance {
  readonly scenes: GameInstance["scenes"];
  private readonly shell: GameShell;
  private readonly scene: WordFinderScene;

  constructor(shell: GameShell) {
    this.shell = shell;
    this.scene = new WordFinderScene(shell, {
      onHelp: () => this.help(),
      onCheats: () => this.cheats(),
      onMenu: () => this.openMenu(),
      onLevels: () => this.openLevels(),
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

  cheatLevels(): CheatLevelNav {
    return this.scene.cheatLevels();
  }

  destroy(): void {
    this.scene.dispose();
  }

  /* -------------------------------- dialogs ------------------------------- */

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
    this.shell.showCheats({
      note: "Local helpers. Hints still count as hints; solving fills the grid without rewards or unlocking.",
      sections: [
        cheatSection("actions", "Actions", [
          cheatAction("letter", `Reveal letter (${HINT_LETTER_COST} coins)`, () => {
            this.shell.hideDialog("cheats");
            this.scene.hintLetter();
          }),
          cheatAction("word", `Reveal word (${HINT_WORD_COST} coins)`, () => {
            this.shell.hideDialog("cheats");
            this.scene.hintWord();
          }),
          cheatAction("coins", "Add 100 coins", () => {
            this.shell.hideDialog("cheats");
            this.scene.grantCoins(100);
          }),
          cheatAction("unlock", "Unlock next level", () => {
            this.shell.hideDialog("cheats");
            this.scene.unlockNext();
          }),
          cheatAction(
            "solve",
            "Solve grid (no rewards)",
            () => {
              this.shell.hideDialog("cheats");
              this.scene.solveCheat();
            },
            { variant: "primary" },
          ),
        ]),
      ],
    });
  }

  private openMenu(): void {
    const item = (label: string, onClick: () => void): HTMLElement =>
      h(
        "button",
        {
          class: "shell-button",
          type: "button",
          onclick: () => {
            this.shell.hideDialog("menu");
            onClick();
          },
        },
        label,
      );
    const body = h(
      "div",
      {},
      h(
        "div",
        { class: "shell-overlay-actions" },
        item("Levels", () => this.openLevels()),
        item("Bonus words", () => this.openBonus()),
        item("Settings", () => this.openSettings()),
        item("How to play", () => this.help()),
        item("Cheats", () => this.cheats()),
      ),
    );
    this.shell.showDialog("menu", { title: "Menu", body, actions: [{ label: "Close" }] });
  }

  private openLevels(page = 0): void {
    const state = this.scene.state;
    const maxLevel = Math.max(state.unlocked, state.levelIndex);
    const pages = Math.max(1, Math.ceil(maxLevel / LEVELS_PER_PAGE));
    const current = Math.max(0, Math.min(pages - 1, page));
    const first = current * LEVELS_PER_PAGE + 1;
    const last = Math.min(maxLevel, first + LEVELS_PER_PAGE - 1);

    const grid = h("div");
    Object.assign(grid.style, {
      display: "grid",
      gridTemplateColumns: "repeat(auto-fill, minmax(54px, 1fr))",
      gap: "6px",
      margin: "4px 0 14px",
    });
    for (let level = first; level <= last; level += 1) {
      const unlocked = state.isUnlocked(level);
      const completed = state.isCompleted(level);
      const button = h(
        "button",
        {
          class: "shell-button",
          type: "button",
          disabled: !unlocked,
          onclick: () => {
            this.shell.hideDialog("levels");
            this.scene.goToLevel(level);
          },
        },
        completed ? `${level} ✓` : String(level),
      );
      if (level === state.levelIndex) {
        Object.assign(button.style, { outline: "2px solid #818cf8", outlineOffset: "2px" });
      }
      grid.append(button);
    }

    const actions = [
      ...(current > 0
        ? [{ label: "‹ Prev", close: false, onClick: () => this.openLevels(current - 1) }]
        : []),
      ...(current < pages - 1
        ? [{ label: "Next ›", close: false, onClick: () => this.openLevels(current + 1) }]
        : []),
      { label: "Bonus words", close: false, onClick: () => this.openBonus() },
      { label: "Close" },
    ];

    this.shell.showDialog("levels", {
      title: "Levels",
      body: h(
        "div",
        {},
        h("p", {
          class: "shell-cheat-note",
          text: `Levels unlock in order. Page ${current + 1} of ${pages} (${first}-${last}).`,
        }),
        grid,
      ),
      actions,
    });
  }

  private openBonus(): void {
    const state = this.scene.state;
    const found = [...state.bonusFound].map((word) => word.toUpperCase()).sort();
    const body = h(
      "div",
      {},
      h("p", {
        class: "shell-cheat-note",
        text: `${found.length} of ${state.bonusTotal} possible bonus words found on this wheel.`,
      }),
      found.length
        ? h("p", { text: found.join(" · ") })
        : h("p", {
            text: "No bonus words yet. Any valid word that is not a target word counts, and pays coins once per level.",
          }),
    );
    this.shell.showDialog("bonus", {
      title: "Bonus words",
      wide: true,
      body,
      actions: [{ label: "Close", variant: "primary" }],
    });
  }

  private openSettings(): void {
    const state = this.scene.state;
    const settings = state.settings;
    const theme = settingsStore.getState().theme;
    const dark =
      theme === "dark" ||
      (theme === "system" && (window.matchMedia?.("(prefers-color-scheme: dark)").matches ?? false));

    const toggle = (label: string, value: boolean, onClick: () => void): HTMLElement =>
      h(
        "button",
        {
          class: "shell-button",
          type: "button",
          onclick: () => {
            onClick();
            this.scene.applySettings();
            this.openSettings();
          },
        },
        `${label}: ${value ? "ON" : "OFF"}`,
      );

    const body = h(
      "div",
      {},
      h(
        "div",
        { class: "shell-overlay-actions" },
        toggle("Sound", settings.sound, () => state.setSound(!settings.sound)),
        toggle("Vibration", settings.vibration, () => state.setVibration(!settings.vibration)),
        toggle("Reduced motion", settings.reducedMotion, () => state.setReducedMotion(!settings.reducedMotion)),
        toggle("Dark mode (app theme)", dark, () => settingsStore.getState().setTheme(dark ? "light" : "dark")),
      ),
      h("p", {
        class: "shell-cheat-note",
        text: "Word Finder saves its own sound, vibration and motion settings; dark mode uses the app theme.",
      }),
    );
    this.shell.showDialog("settings", {
      title: "Settings",
      body,
      actions: [{ label: "Done", variant: "primary" }],
    });
  }
}

function helpBody(): HTMLElement {
  const section = (title: string, items: string[]): HTMLElement =>
    h("div", {}, h("h3", { text: title }), h("ul", {}, items.map((item) => h("li", { text: item }))));

  return h(
    "div",
    {},
    section("Goal", [
      "Swipe across the letter wheel to spell words; the crossword above fills in as you find the target words.",
      "Every target word fills its cells, including the cells shared with crossing words.",
      "Complete the grid to clear the level. There is no timer and no way to lose.",
    ]),
    section("Rules", [
      "Each wheel letter can be used once per word - drag back over a letter to remove the last letter.",
      "Words must be at least three letters and exist in the game dictionary.",
      "Any other valid word is a bonus word: +2 coins, once per level.",
      "Levels unlock in order; replaying a level never pays its rewards twice.",
    ]),
    section("Rewards", [
      "Level complete: +10 coins. No hint used: +5. Every bonus word found: +10.",
      "Hints cost coins: reveal one letter or one word. Hints can never make coins negative.",
    ]),
    section("Controls", [
      "Swipe or tap the wheel letters. Tap the last letter again (or Del) to undo.",
      "The centre button shuffles the wheel for free.",
      "Type letters, Backspace to undo and Enter to submit. The Submit and Del buttons cover tap play.",
      "The pad has Shuffle, Hint, Submit and Menu; Menu opens levels, bonus words, settings, help and cheats.",
    ]),
    section("Campaign", [
      "Levels 1-100 are handcrafted wheels; 101+ is a deterministic endless generator.",
      "Progress and settings are saved automatically in gamespace.v2.word-finder.",
    ]),
  );
}

export const wordFinderGame: GameDefinition = {
  meta: {
    id: "word-finder",
    name: "Word Finder",
    category: "words",
    catLabel: "Word",
    description:
      "Swipe letters on the wheel to fill the crossword. 100 handcrafted levels, then endless 101+.",
    modes: ["solo"],
    layouts: ["single"],
    pixelArt: true,
    maxPlayers: 1,
    hiddenInfo: false,
    hud: [
      { key: "level", label: "LEVEL", initial: "1/100" },
      { key: "coins", label: "COINS", initial: "0" },
      { key: "words", label: "WORDS", initial: "0/2" },
      { key: "bonus", label: "BONUS", initial: "0/0" },
    ],
    pad: {
      dpad: false,
      actions: [
        { id: "shuffle", label: "Shuffle", variant: "ghost" },
        { id: "hint", label: "Hint", variant: "ghost" },
        { id: "submit", label: "Submit", variant: "primary" },
        { id: "menu", label: "Menu", variant: "ghost" },
      ],
    },
  },
  create({ shell }) {
    return new WordFinderGame(shell);
  },
};
