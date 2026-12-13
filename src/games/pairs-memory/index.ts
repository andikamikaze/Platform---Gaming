import { h } from "../../app/dom";
import type { GameDefinition, GameInstance } from "../../engine/types";
import type { GameShell } from "../../shell/GameShell";
import { PairsMemoryScene } from "./scene";

class PairsMemoryGame implements GameInstance {
  readonly scenes: GameInstance["scenes"];
  private readonly shell: GameShell;
  private readonly scene: PairsMemoryScene;

  constructor(shell: GameShell) {
    this.shell = shell;
    this.scene = new PairsMemoryScene(shell, {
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
    this.shell.showDialog("help", {
      title: "How to play",
      wide: true,
      body: helpBody(),
      actions: [{ label: "Got it", variant: "primary" }],
    });
  }

  cheats(): void {
    const toggle = (label: string, on: boolean, onClick: () => void): HTMLElement =>
      h(
        "button",
        { class: "shell-button", type: "button", onclick: onClick },
        `${label}: ${on ? "ON" : "OFF"}`,
      );
    const action = (label: string, onClick: () => void): HTMLElement =>
      h("button", { class: "shell-button", type: "button", onclick: onClick }, label);

    this.shell.showDialog("cheats", {
      title: "Cheats",
      body: h(
        "div",
        {},
        toggle("Reveal every card", this.scene.isPeek(), () => {
          this.scene.togglePeek();
          this.cheats();
        }),
        toggle("Freeze the clock", this.scene.isClockFrozen(), () => {
          this.scene.toggleFreeze();
          this.cheats();
        }),
        action("Add 30 seconds", () => this.scene.addTimeCheat()),
        action("Reset move counter", () => this.scene.resetMovesCheat()),
        action("Match one pair", () => {
          this.shell.hideDialog("cheats");
          this.scene.matchPairCheat();
        }),
        action("Show a hint", () => {
          this.shell.hideDialog("cheats");
          this.scene.hint();
        }),
      ),
    });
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
    section("Desktop", [
      "Click a card to flip it, or press 1-9 (0 flips card 10).",
      "Arrow keys move the selection; Space or Enter flips it.",
      "H help, C cheats, P pause, R restart, Esc closes dialogs.",
    ]),
    section("Mobile", [
      "Tap cards, or use the on-screen D-pad and Flip button.",
      "Hint, cheats and pause live in the top bar and pad.",
    ]),
    section("Rules", [
      "Flip two cards at a time. Matching shapes stay open.",
      "Find every pair before the clock or the move budget runs out.",
      "Every two flipped cards cost one move.",
    ]),
    section("Campaign", [
      "100 handcrafted levels grow from 2x2 to 6x6 boards.",
      "Clear level 100 to unlock endless generated levels from 101.",
      "Progress and best scores are saved automatically.",
    ]),
  );
}

export const pairsMemoryGame: GameDefinition = {
  meta: {
    id: "pairs-memory",
    name: "Pairs Memory",
    category: "puzzle",
    catLabel: "Puzzle",
    description: "Flip two cards at a time and match every pair. 100 handcrafted levels, then endless 101+.",
    modes: ["solo"],
    layouts: ["single"],
    maxPlayers: 1,
    hiddenInfo: true,
    hud: [
      { key: "level", label: "LEVEL", initial: "1" },
      { key: "pairs", label: "PAIRS", initial: "0/2" },
      { key: "moves", label: "MOVES", initial: "0/8" },
      { key: "time", label: "TIME", initial: "45s" },
      { key: "best", label: "BEST", initial: "—" },
    ],
    pad: {
      dpad: true,
      actions: [
        { id: "flip", label: "Flip", variant: "primary" },
        { id: "hint", label: "Hint" },
      ],
    },
  },
  create({ shell }) {
    return new PairsMemoryGame(shell);
  },
};
