import { h } from "../../app/dom";
import type { GameDefinition, GameInstance } from "../../engine/types";
import type { GameShell } from "../../shell/GameShell";
import { BadmintonScene } from "./scene";
import { CHEAT_LIST } from "./session";

class BadmintonGame implements GameInstance {
  readonly scenes: GameInstance["scenes"];
  private readonly shell: GameShell;
  private readonly scene: BadmintonScene;

  constructor(shell: GameShell) {
    this.shell = shell;
    this.scene = new BadmintonScene(shell, {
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
    const win = h("button", { class: "shell-button", type: "button" }, "Win match");
    win.addEventListener("click", () => this.scene.cheatWin());
    grid.append(point, win);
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
      "Win the level's target score (win by 2, cap varies by level).",
      "Beat 100 handcrafted levels, then continue into endless challenges from level 101+.",
      "The server wins points only; a coin toss decides who serves first.",
      "Clear, drop or smash past your opponent and keep the shuttle in court.",
    ]),
    section("Controls", [
      "The ring shows where the shuttle is predicted to land.",
      "Mouse: move to aim, left click swing, right click smash.",
      "Touch: drag on the court to move and aim, tap to swing.",
    ]),
    section("Keys", [
      "Arrows/WASD move; hold a direction while swinging to aim.",
      "Space/Enter/J swing \u00b7 Q clear \u00b7 E drop \u00b7 X smash.",
      "I hint \u00b7 H help \u00b7 C cheats \u00b7 P pause \u00b7 R rematch \u00b7 [ ] level \u00b7 B pad.",
    ]),
    section("Touch pad", [
      "Appears automatically on touch devices (or press B / the pad button).",
      "The d-pad moves and aims; Hit swings and serves; Hint toggles the shot coach.",
    ]),
    section("Levels & scores", [
      "Levels 1-100 are the handcrafted legacy campaign; 101+ is the deterministic endless generator.",
      "Win a level to advance. Your best level reached is saved in the gamespace.v2.badminton namespace.",
      "Some levels start you behind or change the shuttle's drag and gravity - read the level note.",
    ]),
  );
}

export const badmintonGame: GameDefinition = {
  meta: {
    id: "badminton",
    name: "Badminton",
    category: "sports",
    catLabel: "Sports",
    description:
      "Rally scoring to 11: clear, drop and smash past the AI shuttler. 100 handcrafted levels, then endless 101+.",
    modes: ["soloBot"],
    layouts: ["single"],
    maxPlayers: 1,
    hiddenInfo: false,
    hud: [
      { key: "level", label: "LEVEL", initial: "1/100" },
      { key: "score", label: "SCORE", initial: "0 : 0" },
      { key: "server", label: "SERVE", initial: "YOU" },
      { key: "mp", label: "MP", initial: "\u2013" },
      { key: "shot", label: "SHOT", initial: "AUTO" },
      { key: "best", label: "BEST", initial: "1" },
      { key: "status", label: "STATUS", initial: "Serve" },
    ],
    pad: {
      dpad: true,
      actions: [
        { id: "hint", label: "Hint", variant: "ghost" },
        { id: "hit", label: "Hit", variant: "primary" },
      ],
    },
  },
  create({ shell }) {
    return new BadmintonGame(shell);
  },
};
