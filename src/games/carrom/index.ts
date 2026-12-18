import { h } from "../../app/dom";
import type { GameDefinition, GameInstance } from "../../engine/types";
import { cheatAction, cheatSection, cheatToggle, type CheatLevelNav } from "../../shell/CheatMenu";
import type { GameShell } from "../../shell/GameShell";
import { CarromScene } from "./scene";

class CarromGame implements GameInstance {
  readonly scenes: GameInstance["scenes"];
  private readonly shell: GameShell;
  private readonly scene: CarromScene;

  constructor(shell: GameShell) {
    this.shell = shell;
    this.scene = new CarromScene(shell, {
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
    this.shell.showCheats(() => {
      const cheats = this.scene.cheats;
      return {
        note: "Solo vs AI only. These mirror the legacy carrom cheat menu.",
        sections: [
          cheatSection("toggles", "Toggles", [
            cheatToggle("assist", "Aim assist", cheats.assist, () => this.scene.toggleCheat("assist")),
            cheatToggle("magnet", "Magnet pockets", cheats.magnet, () =>
              this.scene.toggleCheat("magnet"),
            ),
            cheatToggle("noFoul", "Ignore fouls", cheats.noFoul, () =>
              this.scene.toggleCheat("noFoul"),
            ),
            cheatToggle("slow", "Slow motion", cheats.slow, () => this.scene.toggleCheat("slow")),
            cheatToggle("weakAI", "Weak AI", cheats.weakAI, () => this.scene.toggleCheat("weakAI")),
          ]),
          cheatSection("actions", "Actions", [
            cheatAction("skip", "Skip AI turn", () => {
              this.shell.hideDialog("cheats");
              this.scene.skipAiCheat();
            }),
            cheatAction("white", "Pocket a white", () => {
              this.shell.hideDialog("cheats");
              this.scene.pocketWhiteCheat();
            }),
          ]),
        ],
      };
    });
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
      "Left/Right (or drag the baseline) slides the striker; A/D rotates the aim.",
      "Up/Down raises or lowers power; Space or Enter shoots.",
      "Drag the striker backwards on the board to slingshot, then release.",
      "H help, C cheats, I aim-assist hint, P pause, R restart, Esc closes dialogs.",
    ]),
    section("Mobile", [
      "The pad moves the striker (left/right), rotates the aim (up/down as power) and shoots.",
      "Or drag anywhere near the striker to aim and release to shoot.",
      "Hint toggles the aim-assist guide; Help, Cheats, Pause and Restart are in the top bar.",
    ]),
    section("Rules", [
      "Pocket all 9 of your colour before your opponent does.",
      "The red queen is worth +200; every normal coin is +100.",
      "Pocketing a coin earns an extra turn; pocketing the striker is a foul (-50).",
      "You play white from the bottom baseline; the AI plays black from the top.",
      "Trick levels give a limited number of shots to pocket the target coins.",
    ]),
    section("Campaign", [
      "Levels 1-100 are the handcrafted legacy levels; 101+ is a deterministic endless generator.",
      "Win a level to unlock the next one. Progress and best score are saved in gamespace.v2.carrom.",
    ]),
  );
}

export const carromGame: GameDefinition = {
  meta: {
    id: "carrom",
    name: "Carrom",
    category: "board",
    catLabel: "Board",
    description:
      "Minimalist carrom duel - flick the striker, pocket your coins and beat the AI. 100 handcrafted levels, endless 101+.",
    modes: ["soloBot"],
    layouts: ["single"],
    maxPlayers: 1,
    hiddenInfo: false,
    pixelArt: true,
    hud: [
      { key: "level", label: "LEVEL", initial: "1/100" },
      { key: "shots", label: "SHOTS", initial: "3" },
      { key: "white", label: "WHITE", initial: "9" },
      { key: "black", label: "BLACK", initial: "9" },
      { key: "turn", label: "TURN", initial: "YOUR TURN" },
      { key: "power", label: "POWER", initial: "55%" },
      { key: "note", label: "NOTE", initial: "" },
      { key: "best", label: "BEST", initial: "0" },
    ],
    pad: {
      dpad: true,
      actions: [
        { id: "shoot", label: "Shoot", variant: "primary" },
        { id: "hint", label: "Hint", variant: "ghost" },
      ],
    },
  },
  create({ shell }) {
    return new CarromGame(shell);
  },
};
