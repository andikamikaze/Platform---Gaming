import { h } from "../../app/dom";
import type { GameDefinition, GameInstance } from "../../engine/types";
import type { GameShell } from "../../shell/GameShell";
import { MiniDungeonScene } from "./scene";
import { CHEAT_ACTIONS, CHEAT_TOGGLES } from "./session";

class MiniDungeonGame implements GameInstance {
  readonly scenes: GameInstance["scenes"];
  private readonly shell: GameShell;
  private readonly scene: MiniDungeonScene;

  constructor(shell: GameShell) {
    this.shell = shell;
    this.scene = new MiniDungeonScene(shell, {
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
        text: "Cheats make the run easier but disable best score and campaign progress for it.",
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
      "WASD or arrow keys step one tile.",
      "Space, . or Enter waits a beat.",
      "Click an adjacent tile to step or attack; click yourself to wait; click farther floor to walk toward it.",
      "H help, C cheats, I hint, P pause, R restart, L levels, [ / ] previous / next level, B toggle the touch pad.",
    ]),
    section("Mobile", [
      "Tap an adjacent tile to move or attack, swipe to step, tap yourself to wait.",
      "The HUD icons cover Help, Cheats, Pause, Restart and Exit; the pad has directions, Wait, Hint and Levels.",
    ]),
    section("Rules", [
      "Grab the gold key, then reach the exit arch to escape.",
      "Every move advances the crypt; enemies strike on a telegraphed beat cadence.",
      "Step into an enemy to attack it. Watch for the ! warning before an imp lunges.",
      "Coins, kills and a clean escape build your score; potions restore health.",
      "Traps hurt when you step on them. The exit stays locked until you hold the key.",
    ]),
    section("Campaign", [
      "Levels 1-100 are the handcrafted crypts from the legacy game.",
      "Level 101+ continues with the deterministic endless generator.",
      "Progress and best score are saved under gamespace.v2.mini-dungeon; old progress is intentionally reset.",
    ]),
    section("Cheats", [
      "God mode, reveal map and freeze enemies are toggles.",
      "Full heal, give key, slay all, warp to exit and +10 coins are one-shot actions.",
      "Assisted runs do not unlock levels or save a best score.",
    ]),
  );
}

export const miniDungeonGame: GameDefinition = {
  meta: {
    id: "mini-dungeon",
    name: "Mini Dungeon",
    category: "adventure",
    catLabel: "Adventure",
    description:
      "A beat-driven crypt crawl: grab the gold key, outstep the dead and escape. 100 handcrafted crypts, then endless generated floors from 101+.",
    modes: ["solo"],
    layouts: ["single"],
    maxPlayers: 1,
    hiddenInfo: false,
    hud: [
      { key: "level", label: "LEVEL", initial: "1/100" },
      { key: "hearts", label: "HEARTS", initial: "\u2665\u2665\u2665\u2665\u2665" },
      { key: "key", label: "KEY", initial: "\u2014" },
      { key: "coins", label: "COINS", initial: "0" },
      { key: "round", label: "ROUND", initial: "1" },
      { key: "status", label: "STATUS", initial: "Ready" },
      { key: "score", label: "SCORE", initial: "0" },
      { key: "best", label: "BEST", initial: "0" },
    ],
    pad: {
      dpad: true,
      actions: [
        { id: "wait", label: "Wait", variant: "primary" },
        { id: "hint", label: "Hint", variant: "ghost" },
        { id: "levels", label: "Levels", variant: "ghost" },
      ],
    },
  },
  create({ shell }) {
    return new MiniDungeonGame(shell);
  },
};
