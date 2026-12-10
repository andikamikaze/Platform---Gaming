import { h } from "../../app/dom";
import type { GameDefinition, GameInstance } from "../../engine/types";
import type { GameShell } from "../../shell/GameShell";
import { PoolScene } from "./scene";
import type { CheatKey } from "./session";

class PoolGame implements GameInstance {
  readonly scenes: GameInstance["scenes"];
  private readonly shell: GameShell;
  private readonly scene: PoolScene;

  constructor(shell: GameShell) {
    this.shell = shell;
    this.scene = new PoolScene(shell, {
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
    const cheats = this.scene.cheats;
    const toggle = (
      key: CheatKey,
      label: string,
    ): { label: string; close: boolean; onClick: () => void } => ({
      label: `${label}: ${cheats[key] ? "ON" : "OFF"}`,
      close: false,
      onClick: () => {
        this.scene.toggleCheat(key);
        this.cheats();
      },
    });
    this.shell.showDialog("cheats", {
      title: "Cheats",
      body: h("p", {
        class: "shell-cheat-note",
        text: "Offline only. Cheat runs still unlock levels but never save a best level.",
      }),
      actions: [
        toggle("guide", "Full aim guide"),
        toggle("slow", "Slow motion"),
        toggle("noFoul", "Ignore fouls"),
        { label: "Auto-aim", close: false, onClick: () => this.scene.autoAim() },
        { label: "Pot 1 ball", close: false, onClick: () => this.scene.cheatPot() },
        { label: "Reset fouls", close: false, onClick: () => this.scene.resetFouls() },
        { label: "Instant win", onClick: () => this.scene.cheatWin() },
      ],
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
    section("Goal & fouls", [
      "Pot every ball in your group (solids 1-7), then the 8-ball. In solo, stripes are blockers.",
      "Scratching the cue ball or potting a stripe in solo is a foul. Too many fouls or running out of shots loses the rack.",
      "Potting the 8-ball before your group is clear also loses. Potting your own ball keeps you at the table.",
    ]),
    section("Desktop", [
      "Mouse: point at the table to aim, then click or drag out from the cue ball and release to shoot (farther = stronger).",
      "Left/Right (or A/D) rotate the aim - hold Shift for fine aim. Up/Down (or W/S) change power. Space or Enter shoots.",
      "H help, C cheats, I hint, R restart, P pause, Esc closes dialogs.",
    ]),
    section("Mobile", [
      "Drag anywhere on the table to aim and set power, then release to shoot. Short touch drags need some movement before they fire.",
      "Or use the pad: the d-pad rotates (left/right) and changes power (up/down); Hint shows a suggested shot and Shoot fires.",
    ]),
    section("Modes", [
      "Solo campaign: one player clears solids while stripes block the pockets.",
      "Vs bot: you take solids, the bot takes stripes, and turns alternate until one group is cleared and the 8-ball drops.",
    ]),
    section("Campaign", [
      "Levels 1-100 are the handcrafted levels from the original game; 101+ is a deterministic endless generator.",
      "Winning unlocks the next level. Progress and best level are saved under gamespace.v2.pool.",
      "Cheats and hints still let you finish, but only clean runs update the best level.",
    ]),
  );
}

export const poolGame: GameDefinition = {
  meta: {
    id: "pool",
    name: "Pool",
    category: "casual",
    catLabel: "Casual",
    description:
      "Mini 8-ball: pot your group, then the 8-ball before the shot limit runs out. 100 handcrafted levels, endless 101+.",
    modes: ["solo", "soloBot"],
    layouts: ["single"],
    maxPlayers: 1,
    hiddenInfo: false,
    hud: [
      { key: "level", label: "LEVEL", initial: "1/100" },
      { key: "group", label: "GROUP", initial: "Solid" },
      { key: "left", label: "LEFT", initial: "0" },
      { key: "fouls", label: "FOUL", initial: "0/3" },
      { key: "shots", label: "SHOT", initial: "0/0" },
      { key: "best", label: "BEST", initial: "0" },
      { key: "status", label: "STATUS", initial: "Ready" },
      { key: "note", label: "NOTE", initial: "" },
    ],
    pad: {
      dpad: true,
      actions: [
        { id: "hint", label: "Hint", variant: "ghost" },
        { id: "shoot", label: "Shoot", variant: "primary" },
      ],
    },
  },
  create({ shell }) {
    return new PoolGame(shell);
  },
};
