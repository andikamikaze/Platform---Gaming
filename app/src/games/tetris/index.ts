import { h } from "../../app/dom";
import type { GameDefinition, GameInstance } from "../../engine/types";
import type { GameShell } from "../../shell/GameShell";
import { TetrisScene } from "./scene";
import {
  CHEAT_DESCRIPTIONS,
  CHEAT_KEYS,
  CHEAT_LABELS,
  type CheatAction,
} from "./session";

class TetrisGame implements GameInstance {
  readonly scenes: GameInstance["scenes"];
  private readonly shell: GameShell;
  private readonly scene: TetrisScene;

  constructor(shell: GameShell) {
    this.shell = shell;
    this.scene = new TetrisScene(shell, {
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
    const grid = h("div", { class: "shell-cheats" });
    for (const key of CHEAT_KEYS) {
      const button = h(
        "button",
        { class: "shell-button", type: "button" },
        `${CHEAT_LABELS[key]}: ${this.scene.cheatEnabled(key) ? "ON" : "OFF"}`,
      );
      button.addEventListener("click", () => {
        const on = this.scene.toggleCheat(key);
        button.textContent = `${CHEAT_LABELS[key]}: ${on ? "ON" : "OFF"}`;
      });
      grid.append(button);
    }
    const shortcuts: Array<{ label: string; action: CheatAction }> = [
      { label: "Clear bottom row", action: "clearRow" },
      { label: "Skip level", action: "skipLevel" },
      { label: "Send 2 garbage (duel)", action: "garbage" },
    ];
    for (const shortcut of shortcuts) {
      const button = h("button", { class: "shell-button", type: "button" }, shortcut.label);
      button.addEventListener("click", () => {
        this.shell.hideDialog("cheats");
        this.scene.cheatAction(shortcut.action);
      });
      grid.append(button);
    }
    grid.append(
      h(
        "button",
        {
          class: "shell-button",
          type: "button",
          onclick: () => {
            this.scene.disableCheats();
            this.cheats();
          },
        },
        "Disable all",
      ),
    );

    this.shell.showDialog("cheats", {
      title: "Cheats",
      body: h(
        "div",
        {},
        h("p", {
          class: "shell-cheat-note",
          text: "Cheat runs are not saved as best scores or campaign progress.",
        }),
        grid,
        h("p", {
          class: "shell-cheat-note",
          text: CHEAT_KEYS.map((key) => `${CHEAT_LABELS[key]}: ${CHEAT_DESCRIPTIONS[key]}`).join(" "),
        }),
      ),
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
      "Solo: clear the target number of lines for the level. Levels 1-100 are the handcrafted campaign; 101+ is the deterministic endless generator.",
      "Each level fixes its piece order, starting garbage and speed, so a level always plays the same way. The well stays open - stack smart and clear lines.",
      "VS Bot: race the bot to 12 lines. Clearing 2+ lines at once sends garbage to the bot; topping out loses.",
      "Both duel boards share the same piece order. The player who starts first is picked at random and gets a head start.",
    ]),
    section("Keyboard", [
      "Left / Right move · Down soft drop (+1 per row).",
      "Up or X rotates clockwise · Z rotates counter-clockwise.",
      "Space hard drop (+2 per row) · P pause · R restart.",
      "H help · C cheats · I hint · M toggles Solo / VS Bot · [ ] previous / next level.",
    ]),
    section("Mouse & touch", [
      "Click a column to slide the piece there; double-click or Shift+click hard drops.",
      "Right-click or scroll rotates the piece.",
      "Use the on-screen pad below the board: arrows to move, Rotate, Hard drop and Hint.",
    ]),
    section("Scoring", [
      "Clearing 1 / 2 / 3 / 4 lines scores 100 / 300 / 500 / 800 x level.",
      "Soft drop adds 1 point per row and hard drop adds 2 per row.",
      "Best score and campaign progress are saved under gamespace.v2.tetris.",
    ]),
  );
}

export const tetrisGame: GameDefinition = {
  meta: {
    id: "tetris",
    name: "Tetris",
    category: "arcade",
    catLabel: "Arcade",
    description:
      "Stack falling blocks and clear lines across 100 handcrafted campaign levels, then endless 101+. Solo or VS Bot.",
    modes: ["solo", "soloBot"],
    layouts: ["single"],
    maxPlayers: 1,
    hiddenInfo: false,
    hud: [
      { key: "level", label: "LEVEL", initial: "1/100" },
      { key: "score", label: "SCORE", initial: "0" },
      { key: "lines", label: "LINES", initial: "0/3" },
      { key: "goal", label: "GOAL", initial: "3 lines" },
      { key: "mode", label: "MODE", initial: "Solo" },
      { key: "best", label: "BEST", initial: "0" },
    ],
    pad: {
      dpad: true,
      actions: [
        { id: "rotate", label: "Rotate", variant: "ghost" },
        { id: "drop", label: "Hard drop", variant: "primary" },
        { id: "hint", label: "Hint", variant: "ghost" },
      ],
    },
  },
  create({ shell }) {
    return new TetrisGame(shell);
  },
};
