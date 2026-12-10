import { h } from "../../app/dom";
import type { GameDefinition, GameInstance } from "../../engine/types";
import type { GameShell } from "../../shell/GameShell";
import { PaperIoScene } from "./scene";
import { CHEAT_DESCRIPTIONS, CHEAT_KEYS, CHEAT_LABELS } from "./session";

class PaperIoGame implements GameInstance {
  readonly scenes: GameInstance["scenes"];
  private readonly shell: GameShell;
  private readonly scene: PaperIoScene;

  constructor(shell: GameShell) {
    this.shell = shell;
    this.scene = new PaperIoScene(shell, {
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
            this.scene.cheatAction("time");
            this.cheats();
          },
        },
        "+30 seconds",
      ),
      h(
        "button",
        {
          class: "shell-button",
          type: "button",
          onclick: () => {
            this.scene.cheatAction("land");
            this.cheats();
          },
        },
        "Claim 10% land",
      ),
      h(
        "button",
        {
          class: "shell-button",
          type: "button",
          onclick: () => {
            this.shell.hideDialog("cheats");
            this.scene.cheatAction("clear");
          },
        },
        "Eliminate rivals",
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
      "Arrow keys or WASD steer; the pad below the arena works too.",
      "H help · C cheats · P pause · R restart · I hint · [ ] previous / next level.",
    ]),
    section("Mobile", ["Use the on-screen D-pad to steer; the Hint button marks a safe route."]),
    section("Rules", [
      "Leave your zone to draw a trail, then return home to claim the loop - and any pocket it encloses.",
      "Cross a rival's trail to eliminate them; never touch your own trail or a wall.",
      "Reach the level's land target before the clock ends, or eliminate every rival, to clear it.",
      "Levels 1-100 are curated arenas; 101+ is the endless arena.",
    ]),
    section("Campaign", [
      "Win a level to unlock the next one. The endless generator continues from 101.",
      "Progress and best score are saved under gamespace.v2.paper-io.",
    ]),
  );
}

export const paperIoGame: GameDefinition = {
  meta: {
    id: "paper-io",
    name: "Paper Io",
    category: "arcade",
    catLabel: "Arcade",
    description:
      "Loop out and back to claim land, cut every rival trail and hold the biggest share. 100 curated arenas, then endless 101+.",
    modes: ["solo"],
    layouts: ["single"],
    maxPlayers: 1,
    hiddenInfo: false,
    hud: [
      { key: "level", label: "LEVEL", initial: "1/100" },
      { key: "time", label: "TIME", initial: "2:00" },
      { key: "land", label: "LAND", initial: "2%" },
      { key: "kills", label: "KILLS", initial: "0" },
      { key: "best", label: "BEST", initial: "0" },
    ],
    pad: {
      dpad: true,
      actions: [{ id: "hint", label: "Hint", variant: "ghost" }],
    },
  },
  create({ shell }) {
    return new PaperIoGame(shell);
  },
};
