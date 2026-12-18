import { h } from "../../app/dom";
import type { GameDefinition, GameInstance } from "../../engine/types";
import { cheatSection, cheatToggle, type CheatLevelNav } from "../../shell/CheatMenu";
import type { GameShell } from "../../shell/GameShell";
import { SlotCarsScene } from "./scene";
import { CHEAT_LIST } from "./session";

class SlotCarsGame implements GameInstance {
  readonly scenes: GameInstance["scenes"];
  private readonly shell: GameShell;
  private readonly scene: SlotCarsScene;

  constructor(shell: GameShell) {
    this.shell = shell;
    this.scene = new SlotCarsScene(shell, {
      onHelp: () => this.help(),
      onCheats: () => this.cheats(),
    });
    this.scenes = [this.scene];
  }

  pause(paused: boolean): void {
    this.scene.setPaused(paused);
  }

  restart(): void {
    this.scene.restartRace();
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
    const scene = this.scene;
    this.shell.showCheats(() => ({
      note: "Assists still race, but they do not save best times or unlock levels.",
      sections: [
        cheatSection(
          "assists",
          "Assists",
          CHEAT_LIST.map(([key, label, description]) =>
            cheatToggle(key, label, scene.cheatEnabled(key), () => scene.toggleCheat(key), {
              hint: description,
            }),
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
    section("One button", [
      "Hold Space (or the GAS button, or press the track) to accelerate. Release to coast down.",
      "There is no steering: the car follows its slot groove.",
    ]),
    section("Curves", [
      "Every curve has a safe speed. Flames from the exhaust mean you are too fast for the next curve.",
      "Enter a curve above its safe speed and you deslot: a 2 second stop at zero speed.",
      "The CURVE chip shows the next curve's safe speed and distance. Hint draws the braking point.",
    ]),
    section("Race", [
      "Three laps against three bots. Position is laps first, then track progress.",
      "Finish inside the target position and time to clear the level and unlock the next one.",
      "The race ends after 5 minutes; positions are decided by progress.",
      "Cheats are optional assists and do not advance the campaign.",
      "H help · C cheats · I hint · L levels · P pause · R restart",
    ]),
    section("Levels", [
      "Levels 1-100 are the handcrafted legacy campaign; 101+ is the deterministic endless generator.",
      "Progress and best times are stored under gamespace.v2.slot-cars; old progress is intentionally reset.",
    ]),
  );
}

export const slotCarsGame: GameDefinition = {
  meta: {
    id: "slot-cars",
    name: "Slot Cars",
    category: "racing",
    catLabel: "Racing",
    description: "One-button slot racing: feed the gas, read the curves, beat the bots. 100 campaign levels, endless 101+.",
    modes: ["soloBot"],
    layouts: ["single"],
    maxPlayers: 1,
    hiddenInfo: false,
    hud: [
      { key: "level", label: "LEVEL", initial: "1/100" },
      { key: "lap", label: "LAP", initial: "1/3" },
      { key: "pos", label: "POS", initial: "–/4" },
      { key: "time", label: "TIME", initial: "0.0" },
      { key: "spd", label: "SPD", initial: "0" },
      { key: "curve", label: "CURVE", initial: "–" },
      { key: "target", label: "TARGET", initial: "P3 · 41.3s" },
      { key: "status", label: "STATUS", initial: "Ready" },
      { key: "best", label: "BEST", initial: "–" },
    ],
    pad: {
      dpad: false,
      actions: [
        { id: "gas", label: "GAS", variant: "primary" },
        { id: "hint", label: "Hint", variant: "ghost" },
        { id: "levels", label: "Levels", variant: "ghost" },
      ],
    },
  },
  create({ shell }) {
    return new SlotCarsGame(shell);
  },
};
