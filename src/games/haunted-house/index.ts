import { h } from "../../app/dom";
import type { GameDefinition, GameInstance } from "../../engine/types";
import { cheatAction, cheatSection, cheatToggle, type CheatLevelNav } from "../../shell/CheatMenu";
import type { DialogAction, GameShell } from "../../shell/GameShell";
import { HauntedHouseScene } from "./scene";
import { CHEAT_KEYS, CHEAT_LABELS } from "./session";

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
    this.shell.showCheats(() => {
      const flags = this.scene.cheatState;
      return {
        note: "Using cheats disables your best-time record.",
        sections: [
          cheatSection(
            "toggles",
            "Toggles",
            CHEAT_KEYS.map((key) =>
              cheatToggle(key, CHEAT_LABELS[key], flags[key], () => this.scene.toggleCheat(key)),
            ),
          ),
          cheatSection("actions", "Actions", [
            cheatAction("time", "+60 seconds", () => this.scene.addTime()),
          ]),
        ],
      };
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
    const entered = this.scene.padText;
    const slots = [0, 1, 2, 3].map((index) => entered[index] ?? "\u00b7").join(" ");
    const grid = h("div", {});
    grid.style.cssText =
      "display:grid;grid-template-columns:repeat(3,minmax(64px,1fr));gap:8px;margin-top:12px;";
    for (const key of keys) {
      const button = h(
        "button",
        {
          class: "shell-button",
          type: "button",
          onclick: () => this.scene.pressPadKey(key),
        },
        key === "clr" ? "Clear" : key === "ok" ? "OK" : key,
      );
      button.style.cssText = "min-height:44px;font-size:16px;";
      grid.append(button);
    }
    this.shell.showDialog("keypad", {
      title: "Front door keypad",
      body: h(
        "div",
        {},
        h("p", { text: this.scene.padHint }),
        h("p", { class: "shell-cheat-note" }, `Code: ${slots}`),
        grid,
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

  cheatLevels(): CheatLevelNav {
    return this.scene.cheatLevels();
  }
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
    pixelArt: true,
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
