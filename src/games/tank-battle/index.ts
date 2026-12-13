/*
 * Tank Battle - turn-based tank duel migrated from Gaming/tank-battle.js.
 * The campaign keeps the legacy 100 handcrafted maps and the deterministic
 * endless generator for 101+, with progress stored under
 * gamespace.v2.tank-battle.
 */
import { h } from "../../app/dom";
import type { GameDefinition, GameInstance } from "../../engine/types";
import type { GameShell } from "../../shell/GameShell";
import { CAMPAIGN_LEVELS } from "./levels";
import { TankBattleScene } from "./scene";
import { MAX_LEVEL } from "./session";

class TankBattleGame implements GameInstance {
  readonly scenes: GameInstance["scenes"];
  private readonly shell: GameShell;
  private readonly scene: TankBattleScene;

  constructor(shell: GameShell) {
    this.shell = shell;
    this.scene = new TankBattleScene(shell, {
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
      title: "How to play \u2014 Tank Battle",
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
      });
      grid.append(button);
    };
    const onOff = (value: boolean): string => (value ? "ON" : "OFF");

    action(`God mode: ${onOff(session.cheats.god)}`, () => session.toggleCheat("god"));
    action(`Infinite AP: ${onOff(session.cheats.ap)}`, () => session.toggleCheat("ap"));
    action(`One-hit kill: ${onOff(session.cheats.onehit)}`, () => session.toggleCheat("onehit"));
    action(`Freeze bot: ${onOff(session.cheats.freeze)}`, () => session.toggleCheat("freeze"));
    action("Repair hull", () => session.cheatAction("heal"));
    action("Clear bricks", () => session.cheatAction("clear"));
    action("Skip enemy turn", () => session.cheatAction("skip"));
    action(`Hint: ${onOff(session.hintOn)}`, () => this.scene.hint());
    action("Previous level", () => this.scene.previousLevel(), false);
    action("Next level", () => this.scene.nextLevel(), false);
    action("Pick level...", () => this.openLevels(), false);

    this.shell.showDialog("cheats", {
      title: "Cheats",
      body: h(
        "div",
        {},
        h("p", {
          class: "shell-cheat-note",
          text: "Solo mode only. Cheats still clear the level like the legacy game; best score only counts real progress.",
        }),
        grid,
      ),
    });
  }

  destroy(): void {}

  private openLevels(): void {
    this.shell.hideDialog("cheats");
    const session = this.scene.session;
    const input = h("input", {
      type: "number",
      min: 1,
      max: MAX_LEVEL,
      value: String(session.levelIndex),
      "aria-label": "Level number",
    });
    const load = (index: number): void => {
      if (!Number.isFinite(index) || index < 1) return;
      this.shell.hideDialog("levels");
      this.scene.loadLevel(Math.floor(index));
    };
    this.shell.showDialog("levels", {
      title: "Campaign levels",
      body: h(
        "div",
        {},
        h("p", {
          class: "shell-cheat-note",
          text: `${CAMPAIGN_LEVELS} handcrafted levels, then the deterministic endless generator from 101+. Best level: ${session.bestLevel}. Wins ${session.wins} - losses ${session.losses}.`,
        }),
        h(
          "div",
          { class: "shell-cheats" },
          h(
            "button",
            { class: "shell-button", type: "button", onclick: () => load(session.levelIndex - 1) },
            "Previous",
          ),
          h(
            "button",
            { class: "shell-button", type: "button", onclick: () => load(session.levelIndex + 1) },
            "Next",
          ),
          input,
          h(
            "button",
            { class: "shell-button", type: "button", onclick: () => load(Number(input.value)) },
            "Load level",
          ),
        ),
      ),
      actions: [{ label: "Close" }],
    });
  }
}

function helpBody(): HTMLElement {
  const section = (title: string, items: string[]): HTMLElement =>
    h("div", {}, h("h3", { text: title }), h("ul", {}, items.map((item) => h("li", { text: item }))));

  return h(
    "div",
    {},
    section("Your turn", [
      "Destroy the enemy tank. Each tank has 4 hull points \u2014 every shell that lands takes one.",
      "You get 4 AP per turn: moving costs 1 AP per cell, firing costs 3 AP, aiming is free.",
      "Shoot then reposition, or spend it all on movement. The turn ends automatically at 0 AP, or press End turn.",
    ]),
    section("Terrain", [
      "Brick \u2014 breaches after 2 hits.",
      "Steel \u2014 indestructible cover.",
      "Water \u2014 blocks tanks, shells fly over.",
      "Floor \u2014 open ground.",
    ]),
    section("Desktop", [
      "WASD / arrows move \u00b7 mouse aims \u00b7 click / Space fires \u00b7 right-click a floor cell to auto-move \u00b7 Q/E rotate \u00b7 Enter ends the turn.",
      "I hint \u00b7 H help \u00b7 C cheats \u00b7 P/Esc pause \u00b7 R restart \u00b7 B toggle touch pad.",
    ]),
    section("Mobile", [
      "The d-pad moves (hold to keep moving), the rotate buttons aim, FIRE shoots, END passes the turn, HINT shows the coach line.",
    ]),
    section("Campaign & fair play", [
      "100 handcrafted legacy levels, then the deterministic endless generator from 101+. Win a level to unlock the next.",
      "Progress is saved in gamespace.v2.tank-battle. A coin toss decides who starts and both bases are shuffled each battle.",
      "The bot thinks about a second per action \u2014 use the time to plan your AP.",
    ]),
  );
}

export const tankBattleGame: GameDefinition = {
  meta: {
    id: "tank-battle",
    name: "Tank Battle",
    category: "action",
    catLabel: "Action",
    description:
      "Turn-based tank duel on always-solvable maps: spend AP to move and fire, breach brick walls, destroy the enemy tank. 100 level campaign lalu endless 101+.",
    modes: ["soloBot"],
    layouts: ["single"],
    maxPlayers: 1,
    hiddenInfo: false,
    hud: [
      { key: "level", label: "LEVEL", initial: "1/100" },
      { key: "theme", label: "MAP", initial: "-" },
      { key: "hp", label: "HP YOU/FOE", initial: "4 / 4" },
      { key: "ap", label: "AP", initial: "4" },
      { key: "turn", label: "TURN", initial: "1" },
      { key: "score", label: "SCORE", initial: "0" },
      { key: "best", label: "BEST", initial: "0" },
      { key: "status", label: "STATUS", initial: "Your turn" },
    ],
    pad: {
      dpad: true,
      actions: [
        { id: "fire", label: "Fire", variant: "primary" },
        { id: "end", label: "End" },
        { id: "ccw", label: "\u21ba" },
        { id: "cw", label: "\u21bb" },
        { id: "hint", label: "Hint", variant: "ghost" },
      ],
    },
  },
  create({ shell }) {
    return new TankBattleGame(shell);
  },
};
