import { h } from "../../app/dom";
import type { GameDefinition, GameInstance } from "../../engine/types";
import type { GameShell } from "../../shell/GameShell";
import { HoleIoScene } from "./scene";
import { CHEAT_DESCRIPTIONS, CHEAT_KEYS, CHEAT_LABELS } from "./session";

class HoleIoGame implements GameInstance {
  readonly scenes: GameInstance["scenes"];
  private readonly shell: GameShell;
  private readonly scene: HoleIoScene;

  constructor(shell: GameShell) {
    this.shell = shell;
    this.scene = new HoleIoScene(shell, {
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
    const toggles = CHEAT_KEYS.map((key) =>
      h(
        "button",
        {
          class: "shell-button",
          type: "button",
          "data-cheat": key,
          onclick: () => {
            this.scene.toggleCheat(key);
            this.cheats();
          },
        },
        `${CHEAT_LABELS[key]}: ${this.scene.cheatEnabled(key) ? "ON" : "OFF"}`,
      ),
    );

    const actions = h(
      "div",
      { class: "shell-cheats" },
      h(
        "button",
        {
          class: "shell-button",
          type: "button",
          onclick: () => {
            this.scene.cheatPoints();
            this.cheats();
          },
        },
        "+500 points",
      ),
      h(
        "button",
        {
          class: "shell-button",
          type: "button",
          onclick: () => {
            this.scene.disableCheats();
            this.cheats();
          },
        },
        "Disable all",
      ),
    );

    this.shell.showDialog("cheats", {
      title: "Cheats",
      wide: true,
      body: h(
        "div",
        {},
        h("p", { text: "Practice tools. Cheat runs do not save best scores or unlock levels." }),
        h("div", { class: "shell-cheats" }, ...toggles),
        actions,
        h("p", {
          class: "shell-cheat-note",
          text: CHEAT_KEYS.map((key) => `${CHEAT_LABELS[key]}: ${CHEAT_DESCRIPTIONS[key]}`).join(" "),
        }),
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
      "WASD or arrow keys steer the hole.",
      "Click-hold and drag the arena to steer toward a target.",
      "H help \u00b7 C cheats \u00b7 P pause \u00b7 R restart \u00b7 [ ] previous / next level.",
    ]),
    section("Mobile", [
      "Use the on-screen D-pad under the arena.",
      "Press and hold the arena to steer toward that spot.",
    ]),
    section("Rules", [
      "Swallow objects that fit your hole to grow bigger.",
      "Objects cannot be swallowed until the hole is large enough.",
      "Reach the level's score target before the clock runs out to advance.",
      "Clear the whole city to start a denser wave and gain bonus time.",
      "Levels 1-100 are the campaign; 101+ is the endless generator.",
      "Best score and level progress save automatically.",
    ]),
    section("Campaign", [
      "Win a level to unlock the next one.",
      "Progress and best score are saved under gamespace.v2.hole-io.",
    ]),
  );
}

export const holeIoGame: GameDefinition = {
  meta: {
    id: "hole-io",
    name: "Hole Io",
    category: "arcade",
    catLabel: "Arcade",
    description:
      "Swallow the city with a growing black hole, outgrow the rivals and hit the score target. 100 handcrafted arenas, then endless 101+.",
    modes: ["solo"],
    layouts: ["single"],
    maxPlayers: 1,
    hiddenInfo: false,
    hud: [
      { key: "level", label: "LEVEL", initial: "1/100" },
      { key: "score", label: "SCORE", initial: "0" },
      { key: "best", label: "BEST", initial: "0" },
      { key: "rank", label: "RANK", initial: "#1" },
      { key: "size", label: "SIZE", initial: "16" },
      { key: "target", label: "TARGET", initial: "200" },
      { key: "wave", label: "WAVE", initial: "1" },
      { key: "time", label: "TIME", initial: "1:40" },
    ],
    pad: { dpad: true },
  },
  create({ shell }) {
    return new HoleIoGame(shell);
  },
};
