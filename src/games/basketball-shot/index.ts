import { h } from "../../app/dom";
import type { GameDefinition, GameInstance } from "../../engine/types";
import { cheatSection, cheatToggle, type CheatLevelNav } from "../../shell/CheatMenu";
import type { GameShell } from "../../shell/GameShell";
import { BasketballShotScene } from "./scene";
import { CHEAT_LIST } from "./session";

class BasketballShotGame implements GameInstance {
  readonly scenes: GameInstance["scenes"];
  private readonly shell: GameShell;
  private readonly scene: BasketballShotScene;

  constructor(shell: GameShell) {
    this.shell = shell;
    this.scene = new BasketballShotScene(shell, {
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
      note: "Offline only. Cheats still clear the level, exactly like the legacy game.",
      sections: [
        cheatSection(
          "toggles",
          "Toggles",
          CHEAT_LIST.map((entry) =>
            cheatToggle(entry.key, entry.label, this.scene.cheatEnabled(entry.key), () =>
              this.scene.toggleCheat(entry.key),
            ),
          ),
        ),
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
    section("Desktop", [
      "Move the mouse over the court to aim; the segmented power meter above the player fills and empties nonstop.",
      "First click confirms the angle (the aim arrow turns green and the degree label gets a check); the second click shoots at the current power.",
      "Up/Down or W/S adjust the angle (this unlocks it again). Space or Enter confirms, then shoots on the next press.",
      "H help \u00b7 C cheats \u00b7 I hint \u00b7 P pause \u00b7 R restart \u00b7 [ ] previous / next level \u00b7 B pad.",
    ]),
    section("Mobile", [
      "Drag on the court to aim; lift your finger to confirm the angle.",
      "Tap Shoot (or tap the court again) to shoot at the current power.",
      "Pad: the stick's up/down fine-tune the angle, Hint marks a solution, Shoot confirms then shoots.",
    ]),
    section("Rules", [
      "Alternate shots with the bot; each level sets its round count, then ties go to sudden death (up to three extra rounds).",
      "Shots from behind the three-point line are worth 3, inside it 2 - the line is labelled 3 PTS on the far side and 2 PTS near the hoop. The higher score when the rounds end wins.",
      "Every spot is verified solvable - find the right angle and power. The hint marks one.",
      "The perfect-shot cheat marks the exact power for your current angle.",
    ]),
    section("Levels & best", [
      "Levels 1-100 are the handcrafted legacy campaign; 101+ is the deterministic endless generator.",
      "Win a level to unlock the next one. Your best score per level is saved under gamespace.v2.basketball-shot.",
    ]),
  );
}

export const basketballShotGame: GameDefinition = {
  meta: {
    id: "basketball-shot",
    name: "Basketball Shot",
    category: "sports",
    catLabel: "Sports",
    description:
      "Aim, time the moving power bar and sink baskets from three distances. 100 handcrafted levels, then endless 101+.",
    modes: ["soloBot"],
    layouts: ["single"],
    maxPlayers: 1,
    hiddenInfo: false,
    pixelArt: true,
    hud: [
      { key: "level", label: "LEVEL", initial: "1/100" },
      { key: "round", label: "ROUND", initial: "1/5" },
      { key: "you", label: "YOU", initial: "0" },
      { key: "bot", label: "BOT", initial: "0" },
      { key: "angle", label: "ANGLE", initial: "52\u00b0" },
      { key: "best", label: "BEST", initial: "\u2013" },
      { key: "status", label: "STATUS", initial: "Aim" },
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
    return new BasketballShotGame(shell);
  },
};
