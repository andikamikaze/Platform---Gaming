import { h } from "../../app/dom";
import type { GameDefinition, GameInstance, GameMenuAction } from "../../engine/types";
import { cheatAction, cheatSection, cheatToggle, type CheatLevelNav } from "../../shell/CheatMenu";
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

  newGame(): void {
    this.scene.newGame();
  }

  /** Main menu: jump straight into the survival endless mode. */
  menuActions(): GameMenuAction[] {
    return [
      {
        id: "endless",
        label: "Mode Endless",
        hint: `Survival tanpa batas · Tier ${this.scene.endlessTier}`,
        onSelect: () => this.scene.startEndless(),
      },
    ];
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
      note: `Practice tools. Cheat runs do not save best scores or unlock levels. ${CHEAT_KEYS.map(
        (key) => `${CHEAT_LABELS[key]}: ${CHEAT_DESCRIPTIONS[key]}`,
      ).join(" ")}`,
      sections: [
        cheatSection(
          "cheats",
          "Cheats",
          CHEAT_KEYS.map((key) =>
            cheatToggle(key, CHEAT_LABELS[key], this.scene.cheatEnabled(key), () =>
              this.scene.toggleCheat(key),
            ),
          ),
        ),
        cheatSection("actions", "Actions", [
          cheatAction("grow", "+10 length", () => this.scene.cheatAction("grow")),
          cheatAction("wipe", "Wipe bots", () => this.scene.cheatAction("wipe")),
          cheatAction("disable", "Disable all", () => this.scene.disableCheats()),
        ]),
      ],
    }));
  }

  destroy(): void {}

  cheatLevels(): CheatLevelNav {
    return this.scene.cheatLevels();
  }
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
    section("Endless mode", [
      "Pick Mode Endless in the main menu: survival without a target, score until you die.",
      "The tier rises every 20 seconds - rivals get faster and hunt harder. Cleared waves respawn.",
      "Each run continues from your saved tier; best score and the tier checkpoint are saved.",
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
    pixelArt: true,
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
