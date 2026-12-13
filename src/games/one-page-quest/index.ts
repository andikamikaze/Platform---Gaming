import { h } from "../../app/dom";
import type { GameDefinition, GameInstance } from "../../engine/types";
import type { GameShell } from "../../shell/GameShell";
import { CHEATS, type CheatKey } from "./logic";
import { OnePageQuestScene } from "./scene";

class OnePageQuestGame implements GameInstance {
  readonly scenes: GameInstance["scenes"];
  private readonly shell: GameShell;
  private readonly scene: OnePageQuestScene;

  constructor(shell: GameShell) {
    this.shell = shell;
    this.scene = new OnePageQuestScene(shell, {
      onHelp: () => this.help(),
      onCheats: () => this.cheats(),
    });
    this.scenes = [this.scene];
  }

  pause(paused: boolean): void {
    this.scene.setPaused(paused);
  }

  restart(): void {
    this.scene.restartRun();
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
    const buttons = CHEATS.map(([key, label]) =>
      h(
        "button",
        {
          class: "shell-button",
          type: "button",
          "data-cheat": key,
          onclick: () => this.scene.applyCheat(key as CheatKey),
        },
        label,
      ),
    );
    const body = h(
      "div",
      {},
      h("p", { text: "Cheats help a run along; the best score still tracks your highest fight." }),
      h("div", { class: "shell-cheats" }, buttons),
    );
    this.shell.showDialog("cheats", { title: "Cheats", wide: true, body });
  }

  destroy(): void {}
}

function helpBody(): HTMLElement {
  const section = (title: string, items: string[]): HTMLElement =>
    h("div", {}, h("h3", { text: title }), h("ul", {}, items.map((item) => h("li", { text: item }))));

  return h(
    "div",
    {},
    section("Desktop", [
      "Click dice to include them in your combo; right-click, Shift-click or hold to keep them for rerolls.",
      "Space rolls, Enter attacks (or advances from the merchant), 1-5 pick dice, I hints.",
      "H help, C cheats, P or Esc pause, R restart, B toggles the touch pad.",
    ]),
    section("Mobile", [
      "Tap a die to pick it, tap again to remove it; long-press a die to hold it.",
      "The on-screen pad has Roll, Attack and Hint buttons; swipe right to roll.",
    ]),
    section("Rules", [
      "Roll 5 dice, pick at least 2, then multiply STR \u00d7 ACC and beat the enemy threshold.",
      "Beat 2\u00d7 the threshold for a Critical Victory and a free chest.",
      "Leftover rerolls become gold. At the merchant, match dice to slots to upgrade faces, combos, equipment and potions.",
      "Act 1 punishes non-critical wins, Act 2 removes ACC from even faces, Act 3 disables equipment unless you pay 40 gold.",
      "A boss that beats you ends the run; clear 100 handcrafted levels and continue into endless 101+.",
    ]),
    section("Campaign", [
      "Levels 1-100 are the handcrafted encounters from the legacy game.",
      "Level 101+ uses the deterministic endless generator.",
      "Progress and best score are saved under gamespace.v2.one-page-quest; old progress is intentionally reset.",
    ]),
    section("Cheats", [
      "+100 gold, +5 rerolls, +20 STR & ACC on every combo, or an instant win for the current fight.",
    ]),
  );
}

export const onePageQuestGame: GameDefinition = {
  meta: {
    id: "one-page-quest",
    name: "One Page Quest",
    category: "rpg",
    catLabel: "RPG",
    description:
      "A solo dice roguelike: roll 5 dice, form Yahtzee-style combos, multiply STR \u00d7 ACC to beat 3 acts of monsters, shop between fights, then go endless past level 100.",
    modes: ["solo"],
    layouts: ["single"],
    maxPlayers: 1,
    hiddenInfo: false,
    hud: [
      { key: "level", label: "LEVEL", initial: "1/100" },
      { key: "act", label: "ACT", initial: "1" },
      { key: "hero", label: "HERO", initial: "\u2014" },
      { key: "gold", label: "GOLD", initial: "0" },
      { key: "rolls", label: "ROLLS", initial: "\u2014" },
      { key: "score", label: "SCORE", initial: "0" },
      { key: "best", label: "BEST", initial: "0" },
    ],
    pad: {
      dpad: false,
      actions: [
        { id: "roll", label: "Roll", variant: "primary" },
        { id: "attack", label: "Attack" },
        { id: "hint", label: "Hint", variant: "ghost" },
      ],
    },
  },
  create({ shell }) {
    return new OnePageQuestGame(shell);
  },
};
