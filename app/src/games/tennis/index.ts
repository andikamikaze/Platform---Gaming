import { h } from "../../app/dom";
import type { GameDefinition, GameInstance } from "../../engine/types";
import type { GameShell } from "../../shell/GameShell";
import { TennisScene } from "./scene";
import { CHEAT_LIST, type CheatKey } from "./session";

class TennisGame implements GameInstance {
  readonly scenes: GameInstance["scenes"];
  private readonly shell: GameShell;
  private readonly scene: TennisScene;

  constructor(shell: GameShell) {
    this.shell = shell;
    this.scene = new TennisScene(shell, {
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
      const cheatKey: CheatKey = key;
      const button = h(
        "button",
        { class: "shell-button", type: "button" },
        `${label}: ${this.scene.cheatEnabled(cheatKey) ? "ON" : "OFF"}`,
      );
      button.addEventListener("click", () => {
        const on = this.scene.toggleCheat(cheatKey);
        button.textContent = `${label}: ${on ? "ON" : "OFF"}`;
      });
      grid.append(button);
    }
    const point = h("button", { class: "shell-button", type: "button" }, "+1 point");
    point.addEventListener("click", () => this.scene.cheatPoint());
    const game = h("button", { class: "shell-button", type: "button" }, "+1 game");
    game.addEventListener("click", () => this.scene.cheatGame());
    const set = h("button", { class: "shell-button", type: "button" }, "Win set");
    set.addEventListener("click", () => this.scene.cheatSet());
    const reroll = h("button", { class: "shell-button", type: "button" }, "New opponent");
    reroll.addEventListener("click", () => this.scene.reroll());
    grid.append(point, game, set, reroll);
    this.shell.showDialog("cheats", {
      title: "Cheats",
      body: h(
        "div",
        {},
        h("p", {
          class: "shell-cheat-note",
          text: "Cheats still clear the level, like the legacy game. Best level only counts real progress.",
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
      "Points make a game, games make the set: 0/15/30/40 with deuce and advantage.",
      "First to the level's target games (win by 2, sudden death once both reach it) wins the set.",
      "Beat 100 handcrafted levels, then continue into endless challenges from level 101+.",
      "The coin toss decides who serves first.",
    ]),
    section("Movement", [
      "Desktop: WASD / arrows, or hold and drag the mouse on the court.",
      "Mobile: the virtual d-pad, or hold and drag a finger on the court.",
    ]),
    section("Hitting", [
      "Space / tap-release / the SWING pad button. The ball must be in reach and on your side.",
      "High contact = smash, low contact = lob. Hold Up while hitting for a lob, Down for a drop shot.",
      "The white marker shows where the ball is coming down.",
    ]),
    section("Serving", [
      "Hold Space / SWING / touch to charge, release in the green zone (45-85%).",
      "Left/right (or drag) places the serve. Power above 92% is a fault.",
      "Two faults and the point goes to the opponent.",
    ]),
    section("Levels & score", [
      "Levels 1-100 are the handcrafted legacy campaign; 101+ is the deterministic endless generator.",
      "Win the set to unlock the next level. Your best level is saved in the gamespace.v2.tennis namespace.",
      "Each level sets the surface (hard, clay, grass) and the CPU's speed, reaction, error and style.",
    ]),
    section("Keys & pad", [
      "H help \u00b7 C cheats \u00b7 I hint \u00b7 P pause \u00b7 R restart \u00b7 [ ] previous / next level \u00b7 B pad.",
      "The touch pad appears automatically on touch devices; SWING serves and hits while the d-pad moves and aims.",
    ]),
  );
}

export const tennisGame: GameDefinition = {
  meta: {
    id: "tennis",
    name: "Tennis",
    category: "sports",
    catLabel: "Sports",
    description:
      "Top-down tennis: position, time the swing, charge serves into the green zone and win the set. 100 handcrafted levels, then endless 101+.",
    modes: ["soloBot"],
    layouts: ["single"],
    maxPlayers: 1,
    hiddenInfo: false,
    hud: [
      { key: "level", label: "LEVEL", initial: "1/100" },
      { key: "score", label: "SCORE", initial: "0 \u00b7 0" },
      { key: "games", label: "GAMES", initial: "0-0" },
      { key: "state", label: "STATE", initial: "\u2013" },
      { key: "serve", label: "SERVE", initial: "YOU" },
      { key: "best", label: "BEST", initial: "1" },
      { key: "status", label: "STATUS", initial: "Your serve" },
    ],
    pad: {
      dpad: true,
      actions: [
        { id: "hint", label: "Hint", variant: "ghost" },
        { id: "swing", label: "Swing", variant: "primary" },
      ],
    },
  },
  create({ shell }) {
    return new TennisGame(shell);
  },
};
