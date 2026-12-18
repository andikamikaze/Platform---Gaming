import { h } from "../../app/dom";
import type { GameDefinition, GameInstance } from "../../engine/types";
import { cheatAction, cheatSection, type CheatLevelNav } from "../../shell/CheatMenu";
import type { GameShell } from "../../shell/GameShell";
import { PoliceEmpireScene } from "./scene";

class PoliceEmpireTycoonGame implements GameInstance {
  readonly scenes: GameInstance["scenes"];
  private readonly shell: GameShell;
  private readonly scene: PoliceEmpireScene;

  constructor(shell: GameShell) {
    this.shell = shell;
    this.scene = new PoliceEmpireScene(shell, {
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

  newGame(): void {
    this.scene.newGame();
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
    const scene = this.scene;
    this.shell.showCheats({
      note: "Using any cheat marks this level: campaign progress is not saved.",
      sections: [
        cheatSection("actions", "Actions", [
          cheatAction("money", "+$1000", () => scene.cheat("money")),
          cheatAction("time", "+30 detik", () => scene.cheat("time")),
          cheatAction("win", "Menang instan", () => scene.cheat("win"), { variant: "primary" }),
        ]),
      ],
    });
  }

  cheatLevels(): CheatLevelNav {
    return this.scene.cheatLevels();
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
      "Campaign: 100 handcrafted police scenarios, then endless levels 101+ from a seeded generator.",
      "Reach the target police value before the time limit runs out and before reputation hits 0.",
      "Police value = cash + the asset value of officers and cells bought above the start.",
    ]),
    section("Actions", [
      "Rekrut Petugas: adds an officer; every 2 officers process 1 prisoner per day.",
      "Bangun Sel: adds prisoner capacity so patrols can keep arresting.",
      "Patroli: lowers crime by 5, arrests criminals and raises reputation by 1.",
      "Upgrade: raises reputation by 10. It does not lower crime; patrol for that.",
    ]),
    section("Economy", [
      "Every day (10 seconds) prisoners are processed: $50 x the level income multiplier each, up to 1 per 2 officers.",
      "Prisoners come from patrols and random events; full cells block new arrests.",
      "Officers and cells count as assets, so investing them does not lose target value.",
      "Crime rises every 5 seconds. Above 70% a crime wave can fine you and cut reputation.",
    ]),
    section("Controls", [
      "Click the action buttons or press 1 hire, 2 build, 3 patrol, 4 upgrade.",
      "Touch pad: the four action buttons. H help, C cheats, P pause, R restart, Esc closes dialogs.",
      "Enter continues to the next level (or retries) after a result.",
    ]),
    section("Campaign & progress", [
      "Progress is saved under gamespace.v2.police-empire-tycoon; the legacy keys are ignored.",
      "A fair win unlocks the next level; level 100 opens endless 101+.",
      "Cheats mark the level invalid: its result does not unlock progress.",
    ]),
    section("Tips", [
      "Build capacity early: income only comes from processed prisoners.",
      "Keep cash for patrols; do not spend everything on officers.",
      "High crime: patrol more often before the wave hits.",
    ]),
  );
}

export const policeEmpireTycoonGame: GameDefinition = {
  meta: {
    id: "police-empire-tycoon",
    name: "Police Empire",
    category: "strategy",
    catLabel: "Strategy",
    description:
      "Membangun dan mengelola kantor polisi: rekrut petugas, bangun sel, tangkap penjahat, dan jaga reputasi kota. 100 level handcrafted, lalu endless 101+.",
    modes: ["solo"],
    layouts: ["single"],
    maxPlayers: 1,
    hiddenInfo: false,
    pixelArt: true,
    hud: [
      { key: "level", label: "LEVEL", initial: "1/100" },
      { key: "value", label: "NILAI", initial: "$1000" },
      { key: "target", label: "TARGET", initial: "$2050" },
      { key: "day", label: "HARI", initial: "Hari 1/6" },
      { key: "best", label: "PROGRES", initial: "Lv 1" },
      { key: "money", label: "UANG", initial: "$1000" },
      { key: "officers", label: "PETUGAS", initial: "2 Orang" },
      { key: "cells", label: "SEL", initial: "2 Unit" },
      { key: "prisoners", label: "TAHANAN", initial: "0 / 2" },
      { key: "reputation", label: "REPUTASI", initial: "50%" },
      { key: "crime", label: "KEJAHATAN", initial: "30%" },
    ],
    pad: {
      dpad: false,
      actions: [
        { id: "hire", label: "Rekrut" },
        { id: "build", label: "Sel" },
        { id: "patrol", label: "Patroli", variant: "primary" },
        { id: "upgrade", label: "Upgrade" },
      ],
    },
  },
  create({ shell }) {
    return new PoliceEmpireTycoonGame(shell);
  },
};
