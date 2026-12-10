import { h } from "../../app/dom";
import type { GameDefinition, GameInstance } from "../../engine/types";
import type { GameShell } from "../../shell/GameShell";
import { SnakesIoScene } from "./scene";
import { CHEAT_DESCRIPTIONS, CHEAT_KEYS, CHEAT_LABELS } from "./session";

class SnakesIoGame implements GameInstance {
  readonly scenes: GameInstance["scenes"];
  private readonly shell: GameShell;
  private readonly scene: SnakesIoScene;

  constructor(shell: GameShell) {
    this.shell = shell;
    this.scene = new SnakesIoScene(shell, {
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
            this.scene.cheatAction("grow");
            this.cheats();
          },
        },
        "+10 length",
      ),
      h(
        "button",
        {
          class: "shell-button",
          type: "button",
          onclick: () => {
            this.scene.cheatAction("wipe");
            this.cheats();
          },
        },
        "Wipe bots",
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
        h("p", {
          text: "Practice tools. Cheat runs do not save best scores or unlock levels.",
        }),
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
      "Left / Right arrows or A / D steer. Up / W / Shift / Space / B boosts.",
      "Mouse aims the snake (toggle M); hold the pointer down on the arena to boost.",
      "H help · C cheats · P pause · R restart · [ ] previous / next level.",
    ]),
    section("Mobile", [
      "Hold the ◀ / BOOST / ▶ buttons under the arena.",
      "Steering is relative: the snake always moves forward.",
    ]),
    section("Rules", [
      "Snakes always move forward - you steer, you cannot stop.",
      "Eat yellow orbs (+2 segments) and orange orbs (+3, dropped by dead snakes).",
      "Boost burns length (minimum 10 segments). Your own body is safe to touch.",
      "Lose: your head hits a wall, a block or another snake's body.",
      "Win: reach the level's target length or be the last snake standing.",
      "Dead rivals drop food - cut their path!",
    ]),
    section("Campaign", [
      "Levels 1-100 are the handcrafted legacy campaign; 101+ is the deterministic endless generator.",
      "Win a level to unlock the next one. Progress and best score are saved under gamespace.v2.snakes-io.",
    ]),
    section("Cheats", [
      "Invincible, food magnet, slow bots, free boost, +10 length and wipe bots.",
      "Cheat runs do not save best scores or unlock levels.",
    ]),
  );
}

export const snakesIoGame: GameDefinition = {
  meta: {
    id: "snakes-io",
    name: "Snakes Io",
    category: "arcade",
    catLabel: "Arcade",
    description:
      "Steer a snake through a crowded arena, eat orbs, cut rivals off and survive. 100 curated arenas, then endless 101+.",
    modes: ["solo"],
    layouts: ["single"],
    maxPlayers: 1,
    hiddenInfo: false,
    hud: [
      { key: "level", label: "LEVEL", initial: "1/100" },
      { key: "score", label: "SCORE", initial: "0" },
      { key: "length", label: "LENGTH", initial: "17" },
      { key: "target", label: "TARGET", initial: "24" },
      { key: "rivals", label: "RIVALS", initial: "3" },
      { key: "best", label: "BEST", initial: "0" },
    ],
    pad: {
      dpad: false,
      actions: [
        { id: "left", label: "◀", variant: "ghost" },
        { id: "boost", label: "BOOST", variant: "primary" },
        { id: "right", label: "▶", variant: "ghost" },
      ],
    },
  },
  create({ shell }) {
    return new SnakesIoGame(shell);
  },
};
