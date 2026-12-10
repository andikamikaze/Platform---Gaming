import { h } from "../../app/dom";
import type { GameDefinition, GameInstance } from "../../engine/types";
import type { GameShell } from "../../shell/GameShell";
import { ABILITIES, ABILITY_TYPES } from "./logic";
import { PongScene } from "./scene";
import { CHEAT_LIST } from "./session";

class PongGame implements GameInstance {
  readonly scenes: GameInstance["scenes"];
  private readonly shell: GameShell;
  private readonly scene: PongScene;

  constructor(shell: GameShell) {
    this.shell = shell;
    this.scene = new PongScene(shell, {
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
    const grid = h("div", { class: "shell-cheats" });
    for (const [key, label] of CHEAT_LIST) {
      const button = h(
        "button",
        { class: "shell-button", type: "button" },
        `${label}: ${this.scene.cheatEnabled(key) ? "ON" : "OFF"}`,
      );
      button.addEventListener("click", () => {
        const on = this.scene.toggleCheat(key);
        button.textContent = `${label}: ${on ? "ON" : "OFF"}`;
      });
      grid.append(button);
    }
    const point = h("button", { class: "shell-button", type: "button" }, "+1 point");
    point.addEventListener("click", () => this.scene.cheatPoint());
    const win = h("button", { class: "shell-button", type: "button" }, "Win now");
    win.addEventListener("click", () => this.scene.cheatWin());
    grid.append(point, win);

    this.shell.showDialog("cheats", {
      title: "Cheats",
      body: h(
        "div",
        {},
        h("p", {
          class: "shell-cheat-note",
          text: "Offline practice only - using any cheat tags the match and skips campaign unlocks.",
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
      "First to the level target (3-9 points). Miss the ball and your opponent scores.",
      "Win a level to unlock the next one. After level 100 the endless generator continues at 101+.",
    ]),
    section("Controls", [
      "W/S or arrow keys move the paddle, or hover / drag the mouse over the court.",
      "Space pause \u00b7 R restart \u00b7 H help \u00b7 C cheats \u00b7 I hint \u00b7 [ ] previous / next level \u00b7 B touch pad.",
      "Mobile: drag on the court, or hold the up/down buttons below it.",
    ]),
    section("Angles & abilities", [
      "Hit with the paddle edge for sharp returns, the center for flat shots.",
      "Steer the ball into a floating pickup: the last player who touched the ball gains the power for a few seconds.",
      "A coin toss decides who serves first; after each point, the scorer serves.",
    ]),
    section("Levels", [
      "Levels 1-100 are the handcrafted legacy campaign; 101+ is the deterministic endless generator.",
      "A straight center corridor is always open, so every arena is fair.",
      "Progress and best level are saved under gamespace.v2.pong.",
    ]),
    h(
      "p",
      { class: "shell-cheat-note" },
      "Pickups: " +
        ABILITY_TYPES.map((type) => `${ABILITIES[type].label} (${ABILITIES[type].dur}s)`).join(
          " \u00b7 ",
        ),
    ),
  );
}

export const pongGame: GameDefinition = {
  meta: {
    id: "pong",
    name: "Pong",
    category: "arcade",
    catLabel: "Arcade",
    description:
      "Minimalist Pong duel: angle your shots, grab ability pickups and clear 100 court variants, then endless 101+. First to the level target.",
    modes: ["soloBot"],
    layouts: ["single"],
    maxPlayers: 1,
    hiddenInfo: false,
    hud: [
      { key: "level", label: "LEVEL", initial: "1/100" },
      { key: "score", label: "YOU", initial: "0" },
      { key: "foe", label: "AI", initial: "0" },
      { key: "serve", label: "SERVE", initial: "YOU" },
      { key: "fx", label: "FX", initial: "\u2013" },
      { key: "best", label: "BEST", initial: "1" },
      { key: "status", label: "STATUS", initial: "Serve" },
    ],
    pad: {
      dpad: true,
      actions: [{ id: "hint", label: "Hint", variant: "ghost" }],
    },
  },
  create({ shell }) {
    return new PongGame(shell);
  },
};
