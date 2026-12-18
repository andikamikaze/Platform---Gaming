import { h } from "../../app/dom";
import type { GameDefinition, GameInstance } from "../../engine/types";
import { cheatAction, cheatSection, cheatToggle, type CheatLevelNav } from "../../shell/CheatMenu";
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
    this.shell.showCheats(() => ({
      note: "Cheats still clear the level, like the legacy game. Best level only counts real progress.",
      sections: [
        cheatSection(
          "toggles",
          "Toggles",
          CHEAT_LIST.map(([key, label]) =>
            cheatToggle(key, label, this.scene.cheatEnabled(key), () => this.scene.toggleCheat(key)),
          ),
        ),
        cheatSection("actions", "Actions", [
          cheatAction("point", "+1 point", () => this.scene.cheatPoint()),
          cheatAction("win", "Win match", () => this.scene.cheatWin()),
        ]),
      ],
    }));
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
      "Win the level's target score (win by 2, cap varies by level).",
      "Beat 100 handcrafted levels, then continue into endless challenges from level 101+.",
      "Rally scoring: every point goes to the rally winner, who serves next; a coin toss decides who serves first.",
      "Clear, drop or smash past your opponent and keep the shuttle in court.",
    ]),
    section("Controls", [
      "The ring shows where the shuttle is predicted to land: a plus is in court, a cross is out.",
      "Mouse: move to aim; a quick click swings, right click smashes.",
      "Touch: drag on the court to move and aim, tap to swing.",
    ]),
    section("Keys", [
      "Arrows/WASD move; hold a direction while swinging to aim.",
      "Space/Enter/J swing \u00b7 Q clear \u00b7 E drop \u00b7 X smash.",
      "I hint \u00b7 H help \u00b7 C cheats \u00b7 P pause \u00b7 R restart \u00b7 [ ] level \u00b7 B pad.",
    ]),
    section("Touch pad", [
      "Appears automatically on touch devices (or press B / the pad button).",
      "The d-pad moves and aims; Hit swings and serves; Hint toggles the shot coach.",
    ]),
    section("Levels & scores", [
      "Levels 1-100 are the handcrafted legacy campaign; 101+ is the deterministic endless generator.",
      "Win a level to advance. Your best level reached is saved in the gamespace.v2.badminton namespace.",
      "Some levels start you behind or change the shuttle's drag and gravity - the level note is shown under the court.",
      "HUD: SCORE you : bot \u00b7 SERVE who serves \u00b7 MP match point \u00b7 SHOT last swing \u00b7 BEST best level.",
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
    pixelArt: true,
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
