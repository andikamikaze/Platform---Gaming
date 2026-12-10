/*
 * Sword Master - deckbuilding roguelike migrated from Gaming/sword-master.js.
 * The campaign keeps the legacy 100 handcrafted encounters and the endless
 * generator for 101+, with progress stored under gamespace.v2.sword-master.
 */
import { h } from "../../app/dom";
import type { GameDefinition, GameInstance } from "../../engine/types";
import type { GameShell } from "../../shell/GameShell";
import { SwordMasterScene } from "./scene";
import { CHEAT_ACTIONS, CHEAT_TOGGLES } from "./session";

class SwordMasterGame implements GameInstance {
  readonly scenes: GameInstance["scenes"];
  private readonly shell: GameShell;
  private readonly scene: SwordMasterScene;

  constructor(shell: GameShell) {
    this.shell = shell;
    this.scene = new SwordMasterScene(shell, {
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
    const toggles = CHEAT_TOGGLES.map(([key, label]) =>
      h(
        "button",
        {
          class: "shell-button",
          type: "button",
          onclick: () => {
            this.scene.toggleCheat(key);
            this.cheats();
          },
        },
        `${label}: ${this.scene.cheatOn(key) ? "ON" : "OFF"}`,
      ),
    );
    const actions = CHEAT_ACTIONS.map(([action, label]) =>
      h(
        "button",
        {
          class: "shell-button",
          type: "button",
          onclick: () => {
            this.scene.applyCheatAction(action);
            this.shell.hideDialog("cheats");
          },
        },
        label,
      ),
    );
    const body = h(
      "div",
      {},
      h("p", {
        text: "Cheats make the run easier but mark it as cheated; a cheated loss does not advance progress.",
      }),
      h("div", { class: "shell-cheats" }, toggles),
      h("div", { class: "shell-cheats" }, actions),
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
      "Click a card to play it; click a foe to target it.",
      "1-9 play hand cards \u00b7 Z/X/V use potions.",
      "E or Enter ends your turn.",
      "H help \u00b7 C cheats \u00b7 I hint \u00b7 P pause \u00b7 R restart \u00b7 L levels.",
    ]),
    section("Mobile", [
      "Tap cards, foes, potions and buttons directly.",
      "The pad below the board cycles choices with the d-pad and confirms with Play; End, Hint, Potion and Levels are one tap away.",
    ]),
    section("Rules", [
      "Climb the level track: each node is a fight, elite, boss, rest, shop or event.",
      "Spend Energy to play cards. Block absorbs damage; Strength, Vulnerable, Weak and Poison change the math.",
      "Win a fight to earn gold and pick one of three cards. Bosses and elites also drop relics.",
      "Rest heals or upgrades a card; shops sell cards, relics, potions and card removal.",
      "Reach and clear level 100 to finish the campaign, then keep going into endless 101+.",
    ]),
    section("Campaign", [
      "Levels 1-100 are the handcrafted encounters from the legacy game.",
      "Level 101+ is the deterministic endless generator, seeded by level number.",
      "Progress and best level are saved in gamespace.v2.sword-master; old progress is intentionally reset.",
    ]),
    section("Cheats", [
      "Invincible, unlimited energy and unlimited gold are toggles.",
      "Full heal, +999 gold, +Relic and Win fight are one-shot actions.",
    ]),
  );
}

export const swordMasterGame: GameDefinition = {
  meta: {
    id: "sword-master",
    name: "Sword Master",
    category: "rpg",
    catLabel: "RPG",
    description:
      "A minimalist deckbuilding roguelike: build a lean deck, climb three acts, slay the bosses. 100 handcrafted encounters, then endless 101+.",
    modes: ["solo"],
    layouts: ["single"],
    maxPlayers: 1,
    hiddenInfo: false,
    hud: [
      { key: "level", label: "LEVEL", initial: "\u2014" },
      { key: "act", label: "ACT", initial: "\u2014" },
      { key: "hp", label: "HP", initial: "\u2014" },
      { key: "gold", label: "GOLD", initial: "\u2014" },
      { key: "deck", label: "DECK", initial: "\u2014" },
      { key: "relics", label: "RELICS", initial: "\u2014" },
      { key: "status", label: "STATUS", initial: "Ready" },
      { key: "best", label: "BEST", initial: "\u2014" },
    ],
    pad: {
      dpad: true,
      actions: [
        { id: "play", label: "Play", variant: "primary" },
        { id: "end", label: "End" },
        { id: "hint", label: "Hint", variant: "ghost" },
        { id: "potion", label: "Potion", variant: "ghost" },
        { id: "levels", label: "Levels", variant: "ghost" },
      ],
    },
  },
  create({ shell }) {
    return new SwordMasterGame(shell);
  },
};
