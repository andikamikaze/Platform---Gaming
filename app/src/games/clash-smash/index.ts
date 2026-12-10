/*
 * Clash Smash - slingshot dash arena action migrated from Gaming/clash-smash.js.
 * The campaign keeps the legacy 100 handcrafted levels and the endless
 * generator for 101+, with progress stored under gamespace.v2.clash-smash.
 */
import { h } from "../../app/dom";
import type { GameDefinition, GameInstance } from "../../engine/types";
import type { GameShell } from "../../shell/GameShell";
import { ClashSmashScene } from "./scene";

class ClashSmashGame implements GameInstance {
  readonly scenes: GameInstance["scenes"];
  private readonly shell: GameShell;
  private readonly scene: ClashSmashScene;

  constructor(shell: GameShell) {
    this.shell = shell;
    this.scene = new ClashSmashScene(shell, {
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
      title: "How to play \u2014 Clash Smash",
      wide: true,
      body: helpBody(),
      actions: [{ label: "Got it", variant: "primary" }],
    });
  }

  cheats(): void {
    this.shell.hideDialog("help");
    const session = this.scene.session;
    const grid = h("div", { class: "shell-cheats" });
    const action = (label: string, run: () => void, keepOpen = true): void => {
      const button = h("button", { class: "shell-button", type: "button" }, label);
      button.addEventListener("click", () => {
        run();
        if (keepOpen) this.cheats();
        else this.shell.hideDialog("cheats");
      });
      grid.append(button);
    };

    action(`God mode: ${session.run.god ? "ON" : "OFF"}`, () => this.scene.session.toggleGod());
    action("Full HP", () => this.scene.session.cheatHeal());
    action("Kill all enemies", () => this.scene.session.cheatKillAll());
    action("Skip stage", () => this.scene.skipStage(), false);

    this.shell.showDialog("cheats", {
      title: "Cheats",
      body: h(
        "div",
        {},
        h("p", {
          class: "shell-cheat-note",
          text: "Cheats disable star, coin and best-score rewards for this run.",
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
      "Clear enemy waves and reach the gate, or defeat the boss.",
      "Earn up to 3 stars: clear, finish with 50%+ HP, and beat the time target.",
      "100 handcrafted levels, then a deterministic endless generator from 101+.",
    ]),
    section("Controls", [
      "Drag anywhere to aim (slingshot); release to dash-smash.",
      "Hit 3+ enemies in one dash for a combo bonus.",
      "Dashing gives a brief invulnerability window.",
      "Keyboard: H help, C cheats, P/Esc pause, R restart, I hint, B touch pad.",
    ]),
    section("Arena", [
      "Bushes give cover and hide you; dashing out of a bush gives bonus damage.",
      "Hedge walls block movement; destructible blocks break after hits.",
      "Bees are fast and hover, minions chase, and the spider boss has three phases with web shots and bee spawns.",
    ]),
    section("Campaign", [
      "Levels 1-100 are the handcrafted table from the legacy game.",
      "Level 101+ is the seeded endless generator (same arena for the same level number).",
      "Stars, best score, coins and current level are saved in gamespace.v2.clash-smash; old progress is intentionally reset.",
    ]),
    section("Touch pad", [
      "Drag anywhere on the arena to aim and release to dash.",
      "The pad buttons provide Hint and Restart; the shell header has Pause, Help and Cheats.",
    ]),
  );
}

export const clashSmashGame: GameDefinition = {
  meta: {
    id: "clash-smash",
    name: "Clash Smash",
    category: "action",
    catLabel: "Action",
    description:
      "Drag to aim, release to dash-smash through arenas. Clear waves, beat the boss, and earn stars. 100 level campaign then endless 101+.",
    modes: ["solo"],
    layouts: ["single"],
    maxPlayers: 1,
    hiddenInfo: false,
    hud: [
      { key: "level", label: "LEVEL", initial: "1/100" },
      { key: "score", label: "SCORE", initial: "0" },
      { key: "best", label: "BEST", initial: "0" },
      { key: "hp", label: "HP", initial: "100%" },
      { key: "combo", label: "COMBO", initial: "\u2014" },
      { key: "status", label: "STATUS", initial: "Ready" },
    ],
    pad: {
      dpad: false,
      actions: [
        { id: "hint", label: "Hint", variant: "ghost" },
        { id: "restart", label: "Restart", variant: "ghost" },
      ],
    },
  },
  create({ shell }) {
    return new ClashSmashGame(shell);
  },
};
