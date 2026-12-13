import { h } from "../../app/dom";
import type { GameDefinition, GameInstance } from "../../engine/types";
import type { DialogAction, GameShell } from "../../shell/GameShell";
import { HauntedHouseScene } from "./scene";
import { CHEAT_KEYS, CHEAT_LABELS, type CheatKey } from "./session";

class HauntedHouseGame implements GameInstance {
  readonly scenes: GameInstance["scenes"];
  private readonly shell: GameShell;
  private readonly scene: HauntedHouseScene;

  constructor(shell: GameShell) {
    this.shell = shell;
    this.scene = new HauntedHouseScene(shell, {
      onHelp: () => this.help(),
      onCheats: () => this.cheats(),
      onJournal: () => this.journal(),
      onKeypad: () => this.keypad(),
      onResult: () => this.result(),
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
    const flags = this.scene.cheatState;
    const toggle = (key: CheatKey, label: string): HTMLElement =>
      h(
        "button",
        {
          class: "shell-button",
          type: "button",
          onclick: () => {
            this.scene.toggleCheat(key);
            this.cheats();
          },
        },
        `${label}: ${flags[key] ? "ON" : "OFF"}`,
      );

    this.shell.showDialog("cheats", {
      title: "Cheats",
      wide: true,
      body: h(
        "div",
        {},
        h("p", {
          class: "shell-cheat-note",
          text: "Using cheats disables your best-time record.",
        }),
        h(
          "div",
          { class: "shell-cheats" },
          ...CHEAT_KEYS.map((key) => toggle(key, CHEAT_LABELS[key])),
          h(
            "button",
            {
              class: "shell-button",
              type: "button",
              onclick: () => {
                this.scene.addTime();
                this.cheats();
              },
            },
            "+60 seconds",
          ),
        ),
      ),
    });
  }

  private journal(): void {
    this.shell.showDialog("journal", {
      title: "Clue journal",
      body: h(
        "ul",
        { class: "shell-help" },
        ...this.scene.journalLines().map((line) => h("li", { text: line })),
      ),
    });
  }

  private keypad(): void {
    const keys = ["1", "2", "3", "4", "5", "6", "7", "8", "9", "clr", "0", "ok"];
    this.shell.showDialog("keypad", {
      title: "Front door keypad",
      body: h(
        "div",
        {},
        h("p", { text: this.scene.padHint }),
        h(
          "p",
          { class: "shell-cheat-note" },
          `Entered: ${this.scene.padText || "-"}`,
        ),
        h(
          "div",
          { class: "shell-cheats" },
          ...keys.map((key) =>
            h(
              "button",
              {
                class: "shell-button",
                type: "button",
                onclick: () => this.scene.pressPadKey(key),
              },
              key === "clr" ? "Clear" : key === "ok" ? "OK" : key,
            ),
          ),
        ),
      ),
    });
  }

  private result(): void {
    const info = this.scene.resultInfo();
    const actions: DialogAction[] = [
      { label: "Retry level", onClick: () => this.scene.restartLevel() },
    ];
    if (info.nextLabel) {
      actions.push({
        label: info.nextLabel,
        variant: "primary",
        onClick: () => this.scene.nextLevel(),
      });
    }
    this.shell.showDialog("result", {
      title: info.title,
      body: info.body,
      actions,
    });
  }

  destroy(): void {}
}

function section(title: string, items: string[]): HTMLElement {
  return h(
    "div",
    {},
    h("h3", { text: title }),
    h("ul", {}, items.map((item) => h("li", { text: item }))),
  );
}

function helpBody(): HTMLElement {
  return h(
    "div",
    { class: "shell-help" },
    section("Goal", [
      "Find the 4 digits hidden in the house and the note that tells their order, then unlock the front door in the Foyer.",
      "Clear 100 handcrafted campaign levels, then survive endless haunted houses from level 101+.",
    ]),
    section("Controls", [
      "A / D or arrow keys - move left / right",
      "W / S - climb stairs up / down",
      "E or click - inspect, open doors, flip switches",
      "F - flashlight (drains battery, repels the ghost)",
      "M - strike a match (short glow, repels the ghost)",
      "I - hint, J - journal, C - cheats, P - pause, R - restart",
      "H or Esc - help / close overlay",
    ]),
    section("Rules", [
      "Lit rooms are safe - the ghost refuses to enter them.",
      "The basement hatch is locked; the brass key is somewhere upstairs.",
      "Salts in the basement restore a nerve. Batteries and matches keep your light alive.",
      "The ghost drains a nerve when it touches you. Zero nerves or zero time ends the run.",
    ]),
    section("Campaign", [
      "Levels 1-100 are the handcrafted houses from the legacy game.",
      "Level 101+ continues with the deterministic endless generator.",
      "Progress and best times are saved under gamespace.v2.haunted-house.",
    ]),
  );
}

export const hauntedHouseGame: GameDefinition = {
  meta: {
    id: "haunted-house",
    name: "Haunted House",
    category: "adventure",
    catLabel: "Adventure",
    description:
      "Explore a dark side-view house, find 4 code clues, keep your light alive and escape the ghost. 100 handcrafted levels, then endless 101+.",
    modes: ["solo"],
    layouts: ["single"],
    maxPlayers: 1,
    hiddenInfo: false,
    hud: [
      { key: "level", label: "LEVEL", initial: "1/100" },
      { key: "time", label: "TIME", initial: "4:00" },
      { key: "nerves", label: "NERVE", initial: "3/3" },
      { key: "torch", label: "TORCH", initial: "100%" },
      { key: "matches", label: "MATCHES", initial: "2" },
      { key: "clues", label: "CLUES", initial: "0/4" },
      { key: "ghost", label: "GHOST", initial: "roaming" },
      { key: "status", label: "STATUS", initial: "Ready" },
    ],
    pad: {
      dpad: true,
      actions: [
        { id: "interact", label: "E", variant: "primary" },
        { id: "flash", label: "F" },
        { id: "match", label: "M" },
        { id: "journal", label: "J" },
        { id: "hint", label: "Hint", variant: "ghost" },
      ],
    },
  },
  create({ shell }) {
    return new HauntedHouseGame(shell);
  },
};
