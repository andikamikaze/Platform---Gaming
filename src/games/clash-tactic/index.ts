/*
 * Clash Tactic - auto-battler strategy migrated from Gaming/clash-tactic.js.
 * The campaign keeps the legacy 100 handcrafted stages and the endless
 * generator for 101+, with progress stored under gamespace.v2.clash-tactic.
 */
import { h } from "../../app/dom";
import type { RoomContext } from "../../core/rooms/types";
import type { GameDefinition, GameInstance } from "../../engine/types";
import type { GameShell } from "../../shell/GameShell";
import { TRAITS, TRAIT_IDS, UNITS } from "./logic";
import type { OnlineClashAction, OnlineClashState } from "./online";
import { ClashTacticScene } from "./scene";
import type { CheatAction } from "./session";

class ClashTacticGame implements GameInstance {
  readonly scenes: GameInstance["scenes"];
  private readonly shell: GameShell;
  private readonly scene: ClashTacticScene;

  constructor(shell: GameShell, room?: RoomContext) {
    this.shell = shell;
    this.scene = new ClashTacticScene(shell, {
      onHelp: () => this.help(),
      onCheats: () => this.cheats(),
    });
    if (room) {
      this.scene.session.enableOnline(
        room as RoomContext<OnlineClashState, OnlineClashAction>,
      );
    }
    this.scenes = [this.scene];
  }

  startRoom(): void {
    this.scene.session.startOnline();
    this.shell.hideRoomLobby();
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
      title: "How to play - Clash Tactic",
      wide: true,
      body: helpBody(),
      actions: [{ label: "Got it", variant: "primary" }],
    });
  }

  cheats(): void {
    this.shell.hideDialog("help");
    if (this.scene.session.onlineMode) {
      this.shell.showDialog("cheats", {
        title: "Cheats",
        body: h("p", { class: "shell-cheat-note", text: "Cheats are disabled in online rooms." }),
        actions: [{ label: "Close" }],
      });
      return;
    }
    const session = this.scene.session;
    const action = (label: string, cheat: CheatAction): HTMLElement => {
      const button = h("button", { class: "shell-button", type: "button" }, label);
      button.addEventListener("click", () => {
        session.applyCheat(cheat);
        if (session.phase === "won" || session.phase === "lost") {
          this.shell.hideDialog("cheats");
        } else {
          this.cheats();
        }
      });
      return button;
    };
    const nav = (label: string, run: () => void): HTMLElement => {
      const button = h("button", { class: "shell-button", type: "button" }, label);
      button.addEventListener("click", () => {
        this.shell.hideDialog("cheats");
        run();
      });
      return button;
    };
    this.shell.showDialog("cheats", {
      title: "Cheats",
      body: h(
        "div",
        {},
        h("p", { class: "shell-cheat-note", text: "Cheats are for testing only." }),
        h(
          "div",
          { class: "shell-cheats" },
          action("+5 Elixir", "elixir"),
          action("Spawn Random Unit", "spawn"),
          action("Max Level Selected", "maxlevel"),
          action("Damage Enemy", "enemy"),
          action("Unlock Next Level", "unlock"),
        ),
        h(
          "div",
          { class: "shell-cheats" },
          nav("Previous Stage", () => this.scene.prevLevel()),
          nav("Next Stage", () => this.scene.nextLevel()),
          nav("Restart Stage", () => this.scene.restartLevel()),
        ),
        h("p", {
          class: "shell-cheat-note",
          text: `Stage ${session.levelIndex}: ${session.level.name} · Best stage ${session.unlocked} · Best score ${session.bestScore}.`,
        }),
      ),
      actions: [{ label: "Close" }],
    });
  }

  destroy(): void {
    this.scene.session.destroyOnline();
  }
}

function helpBody(): HTMLElement {
  const section = (title: string, items: string[]): HTMLElement =>
    h("div", {}, h("h3", { text: title }), h("ul", {}, items.map((item) => h("li", { text: item }))));

  const unitRows = UNITS.map((unit) =>
    h(
      "tr",
      {},
      h("td", { text: unit.name }),
      h("td", { text: `${unit.cost}g` }),
      h("td", { text: `${unit.hp} HP` }),
      h("td", { text: `${unit.dmg} DMG` }),
      h("td", { text: `R${unit.range}` }),
      h("td", { text: unit.traits.map((trait) => TRAITS[trait].label).join(", ") }),
    ),
  );

  const traitLines = TRAIT_IDS.map((traitId) => {
    const trait = TRAITS[traitId];
    const tiers = trait.thresholds
      .map((threshold) => {
        const parts: string[] = [];
        if (threshold.atkSpd) parts.push(`+${Math.round(threshold.atkSpd * 100)}% attack speed`);
        if (threshold.range) parts.push(`+${threshold.range} range`);
        if (threshold.dmg) parts.push(`+${Math.round(threshold.dmg * 100)}% damage`);
        if (threshold.armor) parts.push(`+${Math.round(threshold.armor * 100)}% armour`);
        if (threshold.hp) parts.push(`+${Math.round(threshold.hp * 100)}% HP`);
        return `${threshold.n}: ${parts.join(", ")}`;
      })
      .join(" | ");
    return `${trait.label} - ${tiers}`;
  });

  return h(
    "div",
    {},
    section("Goal", [
      "Clear 100 handcrafted stages. Each stage is a 1v1 auto-battler scenario against a scripted enemy setup; level 101+ is Endless with generated stages.",
      "Reduce the enemy's stage HP to 0 before your own HP runs out or the round limit is reached.",
    ]),
    section("Deploy phase", [
      "Buy units from the 3-card shop using elixir. Click a card to buy it.",
      "Select a placed unit, then click a tile to move/swap it, or click the bench to store it.",
      "3 identical units at the same level merge into the next level (max 3 stars).",
      "Reroll refreshes the shop for 1 elixir. End Deploy starts the battle early; the 25s timer does it automatically.",
      "Each round you gain income (3 + win streak bonus). Enemy waves can reinforce on later rounds.",
    ]),
    section("Battle & win", [
      "Battles auto-resolve: every unit targets the nearest enemy and ranged units attack from distance.",
      "The round winner damages the loser's stage HP: 2 + surviving units + round/3.",
      "If your HP hits 0 or the rounds run out with the enemy alive, the stage is lost.",
    ]),
    section("Traits (counted from your board)", traitLines),
    section("Controls", [
      "Pointer / touch: tap cells, bench slots, shop cards and the action buttons.",
      "Keyboard: R restart, Ctrl+N next stage, Q reroll, X sell, Space end deploy, I hint.",
      "H help, C cheats, P or Esc pause.",
      "Touch pad: Reroll, Sell, Battle (end deploy) and Hint.",
    ]),
    h(
      "table",
      { class: "shell-stats" },
      h(
        "thead",
        {},
        h("tr", {}, ...["Unit", "Cost", "HP", "DMG", "Range", "Traits"].map((title) => h("th", { text: title }))),
      ),
      h("tbody", {}, ...unitRows),
    ),
  );
}

export const clashTacticGame: GameDefinition = {
  meta: {
    id: "clash-tactic",
    name: "Clash Tactic",
    category: "strategy",
    catLabel: "Strategy",
    description:
      "Auto-battler tactics: draft units, build synergies, merge, and outlast the enemy across 100 campaign stages plus endless battles.",
    modes: ["soloBot", "room"],
    layouts: ["single"],
    maxPlayers: 4,
    hiddenInfo: false,
    hud: [
      { key: "turn", label: "STAGE", initial: "L1 R1" },
      { key: "gold", label: "ELIXIR", initial: "0" },
      { key: "score", label: "HP", initial: "30" },
      { key: "best", label: "BEST", initial: "1" },
      { key: "cap", label: "CAP", initial: "0/2" },
      { key: "phase", label: "PHASE", initial: "Deploy" },
    ],
    pad: {
      dpad: false,
      actions: [
        { id: "reroll", label: "Reroll" },
        { id: "sell", label: "Sell", variant: "ghost" },
        { id: "deploy", label: "Battle", variant: "primary" },
        { id: "hint", label: "Hint", variant: "ghost" },
      ],
    },
  },
  create({ shell, room }) {
    return new ClashTacticGame(shell, room);
  },
};
