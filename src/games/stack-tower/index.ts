import { h } from "../../app/dom";
import type { GameDefinition, GameInstance } from "../../engine/types";
import type { GameShell } from "../../shell/GameShell";
import { StackTowerScene } from "./scene";
import type { CheatKey } from "./session";

class StackTowerGame implements GameInstance {
  readonly scenes: GameInstance["scenes"];
  private readonly shell: GameShell;
  private readonly scene: StackTowerScene;

  constructor(shell: GameShell) {
    this.shell = shell;
    this.scene = new StackTowerScene(shell, {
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
    const rows: Array<{ key: CheatKey; label: string }> = [
      { key: "slow", label: "Slow motion (x0.5)" },
      { key: "freeze", label: "Freeze the block" },
      { key: "auto", label: "Auto perfect drop" },
      { key: "wide", label: "Minimum width 60px" },
      { key: "guide", label: "Perfect-zone guide" },
    ];
    const grid = h("div", { class: "shell-cheats" });
    for (const row of rows) {
      const button = h(
        "button",
        { class: "shell-button", type: "button" },
        `${row.label}: ${this.scene.cheatEnabled(row.key) ? "ON" : "OFF"}`,
      );
      button.addEventListener("click", () => {
        const on = this.scene.toggleCheat(row.key);
        button.textContent = `${row.label}: ${on ? "ON" : "OFF"}`;
      });
      grid.append(button);
    }
    const win = h("button", { class: "shell-button", type: "button" }, "Win instantly");
    win.addEventListener("click", () => {
      this.shell.hideDialog("cheats");
      this.scene.cheatWin();
    });
    grid.append(win);

    this.shell.showDialog("cheats", {
      title: "Cheats",
      body: h(
        "div",
        {},
        h("p", {
          class: "shell-cheat-note",
          text: "Cheats only affect the offline duel; the run is not saved as a best score or campaign progress.",
        }),
        grid,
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
      "The block moves left and right. Drop it exactly on the tower to keep stacking.",
      "The overhang gets cut away, so every sloppy drop makes the next block narrower.",
      "A drop inside the tolerance is PERFECT: +50 points and the full width is kept.",
      "Every third perfect drop in a row can restore some width on the harder levels.",
      "No overlap at all collapses the tower. Reach the target height to win the level.",
    ]),
    section("Turns", [
      "You alternate drops with the bot on one shared tower - purple blocks are yours, amber blocks are the bot's.",
      "Whoever places the target-th block wins. A collapsed tower hands the win to the opponent.",
      "Levels 1-100 are the handcrafted campaign; 101+ is the deterministic endless generator.",
    ]),
    section("Controls", [
      "Click/tap the board, the Drop pad button, or Space / Enter / ArrowDown to drop.",
      "P pause, R restart, H help, C cheats, [ / ] previous / next level, Esc closes dialogs.",
      "Best score and campaign progress are saved under gamespace.v2.stack-tower.",
    ]),
  );
}

export const stackTowerGame: GameDefinition = {
  meta: {
    id: "stack-tower",
    name: "Stack Tower",
    category: "casual",
    catLabel: "Casual",
    description:
      "Drop the moving block exactly on the tower, keep the width and out-stack the bot. 100 handcrafted levels, endless 101+.",
    modes: ["soloBot"],
    layouts: ["single"],
    maxPlayers: 1,
    hiddenInfo: false,
    hud: [
      { key: "level", label: "LEVEL", initial: "1/100" },
      { key: "height", label: "HEIGHT", initial: "0" },
      { key: "target", label: "TARGET", initial: "6" },
      { key: "turn", label: "TURN", initial: "YOU" },
      { key: "score", label: "SCORE", initial: "0" },
      { key: "bot", label: "BOT", initial: "0" },
      { key: "perfect", label: "PERFECT", initial: "0" },
      { key: "best", label: "BEST", initial: "0" },
    ],
    pad: {
      dpad: false,
      actions: [
        { id: "drop", label: "Drop", variant: "primary" },
        { id: "hint", label: "Hint", variant: "ghost" },
      ],
    },
  },
  create({ shell }) {
    return new StackTowerGame(shell);
  },
};
