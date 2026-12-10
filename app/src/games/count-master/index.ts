/*
 * Count Master - solo crowd runner migrated from Gaming/count-master.js.
 * The campaign keeps the legacy 100 handcrafted runs and the endless
 * generator for 101+, with progress stored under gamespace.v2.count-master.
 */
import { h } from "../../app/dom";
import type { GameDefinition, GameInstance } from "../../engine/types";
import type { GameShell } from "../../shell/GameShell";
import type { CheatId } from "./logic";
import { CountMasterScene } from "./scene";

class CountMasterGame implements GameInstance {
  readonly scenes: GameInstance["scenes"];
  private readonly shell: GameShell;
  private readonly scene: CountMasterScene;

  constructor(shell: GameShell) {
    this.shell = shell;
    this.scene = new CountMasterScene(shell, {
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
      title: "How to play \u2014 Count Master",
      wide: true,
      body: helpBody(),
      actions: [{ label: "Got it", variant: "primary" }],
    });
  }

  cheats(): void {
    this.shell.hideDialog("help");
    const onOff = (value: boolean): string => (value ? "ON" : "OFF");
    const grid = h("div", { class: "shell-cheats" });
    const run = (id: CheatId, keepOpen = true): void => {
      this.scene.applyCheat(id);
      if (keepOpen) this.cheats();
      else this.shell.hideDialog("cheats");
    };

    grid.append(
      h("button", { class: "shell-button", type: "button", onclick: () => run("plus") }, "+25 crowd"),
      h("button", { class: "shell-button", type: "button", onclick: () => run("double") }, "Double crowd"),
      h(
        "button",
        { class: "shell-button", type: "button", onclick: () => run("inv") },
        `Invincible: ${onOff(this.scene.cheatOn("inv"))}`,
      ),
      h(
        "button",
        { class: "shell-button", type: "button", onclick: () => run("slow") },
        `Slow motion: ${onOff(this.scene.cheatOn("slow"))}`,
      ),
      h("button", { class: "shell-button", type: "button", onclick: () => run("weapon") }, "All weapons"),
      h("button", { class: "shell-button", type: "button", onclick: () => run("skip", false) }, "Skip to boss"),
    );

    this.shell.showDialog("cheats", {
      title: "Cheats",
      body: h(
        "div",
        {},
        h("p", {
          class: "shell-cheat-note",
          text: "Assisted runs do not save best scores or unlock campaign levels.",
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
    section("Desktop", [
      "\u2190 \u2192 or A D steer your crowd.",
      "Click or drag on the track to steer toward a gate.",
      "H help \u00b7 C cheats \u00b7 P pause \u00b7 R restart.",
    ]),
    section("Mobile", [
      "Use the LEFT / RIGHT buttons below the track.",
      "Drag on the track to aim at the better gate.",
    ]),
    section("Rules", [
      "Campaign: 100 handcrafted runs, then endless 101+. Each run has math gates, traps and enemy squads before the boss.",
      "Green gates grow your crowd, red gates shrink it; pick the better side.",
      "Some gates give weapons! Armed units deal bonus damage in fights.",
      "Reach the boss with more runners than its number to clear the level and unlock the next.",
      "Losing every runner ends the run. Only clean wins count for progress and best score.",
    ]),
    section("Campaign", [
      "Level 1-100 are the handcrafted legacy runs; 101+ uses the deterministic endless generator.",
      "Winning unlocks the next level. Progress and best score are saved under gamespace.v2.count-master; old progress is intentionally reset.",
    ]),
  );
}

export const countMasterGame: GameDefinition = {
  meta: {
    id: "count-master",
    name: "Count Master",
    category: "arcade",
    catLabel: "Arcade",
    description:
      "Steer your armed crowd through gates, fight enemies with weapons and defeat the boss. 100 handcrafted runs, endless 101+.",
    modes: ["solo"],
    layouts: ["single"],
    maxPlayers: 1,
    hiddenInfo: false,
    hud: [
      { key: "level", label: "LEVEL", initial: "1" },
      { key: "crowd", label: "CROWD", initial: "10" },
      { key: "best", label: "BEST", initial: "\u2013" },
      { key: "dist", label: "TRACK", initial: "0" },
      { key: "target", label: "TARGET", initial: "\u2013" },
      { key: "boss", label: "BOSS", initial: "\u2013" },
      { key: "weapon", label: "WEAPON", initial: "\u2013" },
      { key: "status", label: "STATUS", initial: "Ready" },
    ],
    pad: {
      dpad: false,
      actions: [
        { id: "left", label: "\u25c0" },
        { id: "right", label: "\u25b6" },
      ],
    },
  },
  create({ shell }) {
    return new CountMasterGame(shell);
  },
};
